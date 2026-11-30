"""Train a small FashionMNIST DNN and save a reproducible learning-curve plot."""

from copy import deepcopy
from pathlib import Path
import random

import matplotlib.pyplot as plt
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, random_split
from torchvision import datasets, transforms


SEED = 42
BATCH_SIZE = 256
MAX_EPOCHS = 12
PATIENCE = 3
OUTPUT_DIR = Path(__file__).parent
CHAPTER_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = CHAPTER_DIR / "data"


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


class FashionClassifier(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.layers = nn.Sequential(
            nn.Flatten(),
            nn.Linear(784, 128),
            nn.ReLU(),
            nn.Dropout(p=0.2),
            nn.Linear(128, 10),
        )

    def forward(self, images: torch.Tensor) -> torch.Tensor:
        return self.layers(images)


def evaluate(
    model: nn.Module,
    data_loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
) -> tuple[float, float]:
    model.eval()
    loss_sum = 0.0
    correct = 0
    total = 0
    with torch.no_grad():
        for images, labels in data_loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            loss_sum += criterion(logits, labels).item() * labels.size(0)
            correct += (logits.argmax(dim=1) == labels).sum().item()
            total += labels.size(0)
    return loss_sum / total, correct / total


def main() -> None:
    set_seed(SEED)
    device = torch.device("cpu")
    transform = transforms.ToTensor()
    full_train = datasets.FashionMNIST(
        root=DATA_DIR, train=True, download=True, transform=transform
    )
    test_dataset = datasets.FashionMNIST(
        root=DATA_DIR, train=False, download=True, transform=transform
    )
    train_dataset, validation_dataset = random_split(
        full_train,
        [54_000, 6_000],
        generator=torch.Generator().manual_seed(SEED),
    )
    loader_generator = torch.Generator().manual_seed(SEED)
    train_loader = DataLoader(
        train_dataset,
        batch_size=BATCH_SIZE,
        shuffle=True,
        num_workers=0,
        generator=loader_generator,
    )
    validation_loader = DataLoader(
        validation_dataset, batch_size=BATCH_SIZE, shuffle=False, num_workers=0
    )
    test_loader = DataLoader(
        test_dataset, batch_size=BATCH_SIZE, shuffle=False, num_workers=0
    )

    model = FashionClassifier().to(device)
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)

    history: dict[str, list[float]] = {
        "train_loss": [],
        "validation_loss": [],
        "validation_accuracy": [],
    }
    best_state = None
    best_epoch = 0
    best_validation_loss = float("inf")
    wait = 0

    for epoch in range(1, MAX_EPOCHS + 1):
        model.train()
        train_loss_sum = 0.0
        train_count = 0
        for images, labels in train_loader:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad()
            logits = model(images)
            loss = criterion(logits, labels)
            loss.backward()
            optimizer.step()
            train_loss_sum += loss.item() * labels.size(0)
            train_count += labels.size(0)

        train_loss = train_loss_sum / train_count
        validation_loss, validation_accuracy = evaluate(
            model, validation_loader, criterion, device
        )
        history["train_loss"].append(train_loss)
        history["validation_loss"].append(validation_loss)
        history["validation_accuracy"].append(validation_accuracy)
        print(
            f"epoch={epoch:02d} train_loss={train_loss:.4f} "
            f"val_loss={validation_loss:.4f} val_accuracy={validation_accuracy:.4f}"
        )

        if validation_loss < best_validation_loss:
            best_validation_loss = validation_loss
            best_epoch = epoch
            best_state = deepcopy(model.state_dict())
            wait = 0
        else:
            wait += 1
            if wait >= PATIENCE:
                print(f"early_stopping=true patience={PATIENCE}")
                break

    assert best_state is not None
    model.load_state_dict(best_state)
    test_loss, test_accuracy = evaluate(model, test_loader, criterion, device)

    epochs = range(1, len(history["train_loss"]) + 1)
    fig, ax1 = plt.subplots(figsize=(8, 4.5))
    ax1.plot(epochs, history["train_loss"], marker="o", label="Train loss")
    ax1.plot(epochs, history["validation_loss"], marker="o", label="Validation loss")
    ax1.set_xlabel("Epoch")
    ax1.set_ylabel("Cross-entropy loss")
    ax1.set_xticks(list(epochs))
    ax1.grid(True, linestyle=":", alpha=0.5)
    ax1.legend(loc="upper right")
    fig.tight_layout()
    figure_path = OUTPUT_DIR / "2026-08-28_fashion-mnist-dnn-learning-curve.png"
    fig.savefig(figure_path, dpi=160)
    print(f"best_epoch={best_epoch} best_val_loss={best_validation_loss:.4f}")
    print(f"test_loss={test_loss:.4f} test_accuracy={test_accuracy:.4f}")
    print(f"learning_curve={figure_path}")


if __name__ == "__main__":
    main()
