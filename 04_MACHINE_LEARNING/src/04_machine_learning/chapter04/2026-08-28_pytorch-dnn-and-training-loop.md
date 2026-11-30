# PyTorch 기초와 심층 신경망(DNN): FashionMNIST 분류까지

## 한 문장 학습 목표

**다층 신경망이 왜 비선형 활성화 함수를 필요로 하는지 이해하고, PyTorch의 자동미분·옵티마이저·검증 루프를 이용해 과적합을 제어하는 이미지 분류 모델을 작성한다.**

---

## 1. 이번 실습의 전체 지도

FashionMNIST는 `28 × 28` 흑백 의류 이미지와 10개 클래스 레이블로 이루어진 분류 데이터셋이다. 한 장의 이미지를 받아 의류 종류별 점수(logit) 10개를 출력하는 모델을 만든다.

```text
이미지 [배치, 1, 28, 28]
        │
     Flatten
        │
벡터 [배치, 784]
        │
 Linear(784 → 128) → ReLU → Dropout(0.2)
        │
 Linear(128 → 10)
        │
logits [배치, 10]
        │
CrossEntropyLoss(정답)       # 내부에서 Softmax + log 손실 처리
        │
loss.backward()              # 각 파라미터의 gradient 계산
        │
optimizer.step()             # 실제 파라미터 갱신
```

여기서 가장 중요한 구분은 다음과 같다.

| 구성 요소         | 하는 일                                | 직접 가중치를 바꾸는가?     |
| ----------------- | -------------------------------------- | --------------------------- |
| 모델 `nn.Module`  | 입력을 logits로 변환                   | 아니오                      |
| 손실 함수         | 예측과 정답의 차이를 숫자 하나로 계산  | 아니오                      |
| `loss.backward()` | 연쇄 법칙으로 기울기 계산              | 아니오. `.grad`에 기록만 함 |
| 옵티마이저        | 기울기와 학습률을 사용해 파라미터 갱신 | 예                          |

---

## 2. 단층 퍼셉트론과 다층 퍼셉트론

### 2.1 단층 퍼셉트론

은닉층이 없는 선형 분류기는 다음 식으로 logits를 만든다.

$$
z = Wx + b
$$

FashionMNIST에서 입력은 `28 × 28 = 784`개, 클래스는 10개다.

$$
784 \times 10 + 10 = 7,850
$$

- 가중치: `784 × 10 = 7,840`
- 편향: 출력 뉴런 수만큼 `10`
- 총 파라미터: **7,850개**

직선(정확히는 고차원 초평면) 하나로만 클래스를 구분하므로, 복잡한 이미지 특징을 표현하는 데 한계가 있다.

### 2.2 은닉층을 넣은 다층 퍼셉트론(MLP/DNN)

은닉 뉴런 128개를 추가하면 구조는 다음과 같다.

```text
784개 입력 → 128개 은닉 뉴런 → 10개 클래스 logits
```

| 층                 |             가중치 수 | 편향 수 |        소계 |
| ------------------ | --------------------: | ------: | ----------: |
| `Linear(784, 128)` | `784 × 128 = 100,352` |     128 |     100,480 |
| `Linear(128, 10)`  |    `128 × 10 = 1,280` |      10 |       1,290 |
| 합계               |                       |         | **101,770** |

파라미터가 약 13배 늘기 때문에 더 복잡한 패턴을 표현할 여지가 생긴다. 대신 학습 시간·메모리·과적합 위험도 함께 증가한다.

---

## 3. 은닉층에는 왜 ReLU 같은 비선형 함수가 필요한가?

활성화 함수 없이 두 선형층을 쌓으면 다음과 같다.

$$
z_1 = W_1x+b_1
$$

$$
z_2 = W_2z_1+b_2
  = W_2(W_1x+b_1)+b_2
  = (W_2W_1)x+(W_2b_1+b_2)
$$

`W_new = W₂W₁`, `b_new = W₂b₁+b₂`로 놓으면 결국 `z₂ = W_new x + b_new`다. 즉 **선형층만 100개를 쌓아도 하나의 선형층과 표현력이 같다.**

ReLU는 이 한계를 깨는 비선형 함수다.

$$
\operatorname{ReLU}(x)=\max(0, x)
$$

| 입력 | ReLU 출력 | 양수 구간의 미분 |
| ---: | --------: | ---------------: |
|   -2 |         0 |                0 |
|    0 |         0 |     관례적으로 0 |
|    3 |         3 |                1 |

양수 구간에서는 기울기가 1이라 시그모이드보다 기울기 소실을 완화하는 데 도움이 된다. 다만 음수 구간에서는 기울기가 0이므로, 특정 뉴런이 계속 음수만 출력하면 학습하지 못하는 **dying ReLU** 문제가 생길 수 있다. 이런 경우 LeakyReLU, GELU 같은 대안을 고려한다.

> ReLU가 기울기 소실을 “완전히 제거”하는 것은 아니다. 깊은 구조에서는 초기화, 정규화, 잔차 연결, 학습률도 함께 중요하다.

---

## 4. 순전파부터 파라미터 갱신까지: 한 미니배치의 5단계

배치 크기가 32라면 입력 텐서의 모양은 보통 `[32, 1, 28, 28]`이다.

1. **순전파**: `logits = model(images)`로 각 이미지에 대한 클래스 점수 10개를 만든다.
2. **손실 계산**: `loss = criterion(logits, labels)`로 예측과 정답의 차이를 계산한다.
3. **이전 기울기 제거**: `optimizer.zero_grad()`를 호출한다. PyTorch는 기본적으로 기울기를 누적한다.
4. **역전파**: `loss.backward()`가 계산 그래프를 거꾸로 따라가 각 `weight.grad`, `bias.grad`를 계산한다.
5. **갱신**: `optimizer.step()`이 기울기와 학습률을 사용해 실제 파라미터를 바꾼다.

SGD의 가장 기본적인 갱신은 다음과 같다.

$$
W \leftarrow W - \eta\frac{\partial L}{\partial W}
$$

- `L`: 손실
- `∂L/∂W`: 가중치가 손실에 미친 영향, 즉 기울기
- `η`: 학습률. 한 번의 이동 보폭

### 역전파와 옵티마이저를 분리해서 기억하기

- 역전파: **어느 방향이 손실을 키우는지** 기울기를 계산한다.
- 옵티마이저: 기울기를 받아 **얼마나 이동할지** 결정하고 파라미터를 갱신한다.

| 옵티마이저     | 핵심 아이디어                           | 입문 실습에서의 위치   |
| -------------- | --------------------------------------- | ---------------------- |
| SGD            | 현재 기울기 방향으로 일정 보폭 이동     | 가장 기본 원리 이해용  |
| SGD + Momentum | 이전 이동 방향을 일부 유지              | 흔들림 완화, 수렴 가속 |
| RMSprop        | 파라미터별 기울기 크기에 맞춰 보폭 조절 | 적응형 학습률 이해용   |
| Adam           | Momentum과 적응형 보폭을 결합           | 딥러닝의 좋은 시작점   |

---

## 5. 손실 함수와 출력층: Softmax를 모델에 넣지 않는 이유

다중 분류에서 마지막 `Linear(128, 10)`은 확률이 아니라 **logits**를 출력한다. logits는 음수·양수 모두 가능하며 합이 1일 필요가 없다.

```python
criterion = nn.CrossEntropyLoss()
loss = criterion(logits, labels)
```

`nn.CrossEntropyLoss`는 내부적으로 `log_softmax`와 음의 로그우도를 결합해 수치적으로 안정된 방식으로 계산한다. 그러므로 학습 중에는 아래처럼 `Softmax`를 모델 끝에 중복해 넣지 않는다.

```python
# 잘못된 예: CrossEntropyLoss 앞에서 확률로 바꾸지 않는다.
probabilities = torch.softmax(logits, dim=1)
loss = criterion(probabilities, labels)
```

예측 클래스만 필요할 때는 logits 중 가장 큰 위치를 선택하면 된다. Softmax는 순서를 바꾸지 않기 때문이다.

```python
predictions = logits.argmax(dim=1)
```

확률 자체가 필요할 때만 평가/추론 단계에서 사용한다.

```python
probabilities = torch.softmax(logits, dim=1)
```

---

## 6. 데이터 분할과 DataLoader

| 데이터     | 목적                            | `shuffle`    |
| ---------- | ------------------------------- | ------------ |
| Train      | 가중치를 실제로 학습            | `True`       |
| Validation | 모델 구조·학습률·조기 종료 판단 | 보통 `False` |
| Test       | 최종 일반화 성능을 한 번 평가   | `False`      |

검증·테스트 데이터가 훈련에 관여하면 성능 수치가 낙관적으로 왜곡된다. 특히 **조기 종료 시점, 드롭아웃 비율, 학습률을 고르는 데 테스트 세트를 쓰면 안 된다.**

`DataLoader`는 데이터를 미니배치로 잘라서 전달한다.

```python
train_loader = DataLoader(train_dataset, batch_size=64, shuffle=True)
```

- 전체 데이터를 한 번에 GPU/CPU 메모리에 올리는 문제를 피한다.
- 배치 단위의 행렬 연산을 이용해 가속기 활용을 돕는다.
- 훈련 데이터의 순서를 매 epoch마다 섞어 특정 클래스 순서를 외우는 현상을 줄인다.

---

## 7. 과소적합과 과적합: loss 곡선을 읽는 법

| 상태        | 훈련 손실 | 검증 손실         | 대표 처방                                      |
| ----------- | --------- | ----------------- | ---------------------------------------------- |
| 과소적합    | 높음      | 높음              | 더 오래 학습, 모델 용량 증가, 특성/전처리 점검 |
| 적절한 학습 | 감소      | 함께 감소 후 안정 | 최적 가중치 저장                               |
| 과적합      | 계속 감소 | 감소하다 상승     | 드롭아웃·가중치 감쇠·데이터 증강·조기 종료     |

### Dropout

학습 모드에서 일정 확률로 뉴런 출력을 0으로 만들어, 일부 뉴런 조합에만 의존하지 않게 한다.

```python
nn.Dropout(p=0.2)
```

- `model.train()`: 드롭아웃 활성화
- `model.eval()`: 드롭아웃 비활성화, 모든 뉴런 사용

PyTorch의 Dropout은 학습 중 출력 크기를 보정하는 inverted dropout 방식이므로 평가 시 추가 보정이 필요 없다.

### 조기 종료(Early Stopping)

검증 손실의 최솟값을 저장하고, 일정 epoch(`patience`) 동안 좋아지지 않으면 학습을 종료한다. 종료하기 전에 **가장 좋았던 가중치**를 다시 복원해야 한다.

---

## 8. 실행 가능한 FashionMNIST DNN 예제

아래 예시는 데이터 다운로드부터 검증 분할, 모델 학습, 조기 종료, 최종 테스트까지 포함한다. 실행 검증에 사용한 완전한 재현 스크립트는 [run_fashion_mnist_dnn.py](2026-08-28_pytorch-dnn/run_fashion_mnist_dnn.py)에 있다. 아래 코드는 학습 루프의 핵심을 읽기 쉽게 보여 주는 버전이다.

```python
from copy import deepcopy
from pathlib import Path

import torch
from torch import nn
from torch.utils.data import DataLoader, random_split
from torchvision import datasets, transforms


# 재현 가능한 실습을 위한 고정 시드
SEED = 42
torch.manual_seed(SEED)

device = torch.device(
    "mps" if torch.backends.mps.is_available()
    else "cuda" if torch.cuda.is_available()
    else "cpu"
)
print(f"device: {device}")


# 1. 데이터: 픽셀 값을 [0, 1] 범위 텐서로 변환한다.
transform = transforms.ToTensor()
data_dir = Path("data")
full_train = datasets.FashionMNIST(
    root=data_dir, train=True, download=True, transform=transform
)
test_dataset = datasets.FashionMNIST(
    root=data_dir, train=False, download=True, transform=transform
)

# 원본 훈련 60,000장 중 54,000/6,000장을 train/validation으로 분리
train_dataset, val_dataset = random_split(
    full_train,
    lengths=[54_000, 6_000],
    generator=torch.Generator().manual_seed(SEED),
)

train_loader = DataLoader(train_dataset, batch_size=64, shuffle=True)
val_loader = DataLoader(val_dataset, batch_size=256, shuffle=False)
test_loader = DataLoader(test_dataset, batch_size=256, shuffle=False)


# 2. 모델: 마지막 층은 logits를 그대로 반환한다.
class FashionClassifier(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Flatten(),             # [N, 1, 28, 28] -> [N, 784]
            nn.Linear(784, 128),
            nn.ReLU(),
            nn.Dropout(p=0.2),
            nn.Linear(128, 10),       # Softmax를 여기서 적용하지 않는다.
        )

    def forward(self, x):
        return self.layers(x)


model = FashionClassifier().to(device)
criterion = nn.CrossEntropyLoss()
optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)


def evaluate(data_loader):
    """평가 손실과 정확도를 반환한다. 이 함수는 파라미터를 갱신하지 않는다."""
    model.eval()
    total_loss = 0.0
    correct = 0
    total = 0

    with torch.no_grad():
        for images, labels in data_loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            loss = criterion(logits, labels)

            total_loss += loss.item() * labels.size(0)
            correct += (logits.argmax(dim=1) == labels).sum().item()
            total += labels.size(0)

    return total_loss / total, correct / total


# 3. 훈련 및 조기 종료
best_state = None
best_val_loss = float("inf")
patience = 5
wait = 0
max_epochs = 30

for epoch in range(1, max_epochs + 1):
    model.train()  # Dropout 활성화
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
    val_loss, val_accuracy = evaluate(val_loader)
    print(
        f"epoch {epoch:02d} | train loss {train_loss:.4f} | "
        f"val loss {val_loss:.4f} | val acc {val_accuracy:.4f}"
    )

    if val_loss < best_val_loss:
        best_val_loss = val_loss
        best_state = deepcopy(model.state_dict())
        wait = 0
    else:
        wait += 1
        if wait >= patience:
            print(f"early stopping: {patience} epochs without improvement")
            break

# 4. 가장 좋은 검증 손실의 가중치를 복원한 뒤, 테스트는 단 한 번 평가한다.
model.load_state_dict(best_state)
test_loss, test_accuracy = evaluate(test_loader)
print(f"test loss {test_loss:.4f} | test accuracy {test_accuracy:.4f}")
```

### 코드에서 반드시 확인할 점

1. `model.train()`과 `model.eval()`을 정확히 전환한다. Dropout의 동작이 달라진다.
2. 평가에서는 `torch.no_grad()`를 사용한다. 기울기 기록을 하지 않아 메모리와 연산을 아낀다.
3. `CrossEntropyLoss`에는 `long` 형식의 클래스 인덱스 레이블(`0~9`)을 전달한다.
4. `best_state`를 복원한 뒤 테스트한다. 마지막 epoch의 모델이 최선이라는 보장은 없다.

### 실행으로 확인한 결과

실행 검증은 고정 시드 `42`, CPU, `batch_size=256`, `Adam(lr=0.001)`, `Dropout(0.2)`, 최대 12 epoch 설정으로 수행했다. FashionMNIST의 원본 훈련 60,000장을 훈련 54,000장·검증 6,000장으로 고정 분할했고, 테스트 10,000장은 학습과 모델 선택에 쓰지 않았다.

| 측정값                   | 관찰값 |
| ------------------------ | -----: |
| 최적 epoch               |     11 |
| 최저 검증 손실           | 0.3201 |
| 최적 epoch의 검증 정확도 | 0.8807 |
| 최종 테스트 손실         | 0.3431 |
| 최종 테스트 정확도       | 0.8783 |

![FashionMNIST DNN 학습·검증 손실](2026-08-28_pytorch-dnn/2026-08-28_fashion-mnist-dnn-learning-curve.png)

관찰: 1~9 epoch에서는 훈련·검증 손실이 함께 꾸준히 감소했다. 10 epoch와 12 epoch에서 검증 손실이 소폭 반등했지만, 11 epoch에서 다시 최저점 `0.3201`을 기록했다. 따라서 마지막 epoch가 아니라 **검증 손실이 가장 낮았던 11 epoch의 가중치**를 복원해 테스트했다. 이 실습의 12 epoch만으로 과적합을 단정할 수는 없지만, 검증 손실을 기준으로 최적 가중치를 선택하는 이유를 보여 준다.

---

## 9. 대표 오류와 빠른 점검법

| 증상                                            | 가능한 원인                    | 우선 확인할 것                                |
| ----------------------------------------------- | ------------------------------ | --------------------------------------------- |
| `CrossEntropyLoss`가 이상하거나 학습이 잘 안 됨 | 모델에서 Softmax를 먼저 적용함 | 마지막 층이 logits를 그대로 반환하는지        |
| GPU/MPS 메모리 부족                             | 배치 또는 모델이 너무 큼       | `batch_size=64`를 32 또는 16으로 낮추기       |
| 검증 정확도가 매번 달라짐                       | 무작위 분할/초기화             | 시드와 `random_split` generator 고정          |
| 검증 시에도 결과가 불안정                       | 평가 모드 전환 누락            | `model.eval()` 호출 여부                      |
| `backward through graph` 오류/기울기 비정상     | 기울기 누적                    | 매 배치마다 `optimizer.zero_grad()` 호출      |
| 훈련 정확도만 높고 검증 정확도 낮음             | 과적합                         | Dropout, weight decay, 데이터 증강, 조기 종료 |
| 훈련/검증 모두 낮음                             | 과소적합 또는 설정 문제        | 학습률, epoch, 입력 shape, 모델 용량          |

---

## 10. 복습 질문

1. 선형층만 여러 개 쌓아도 복잡한 경계를 못 만드는 이유는 무엇인가?
2. `loss.backward()`와 `optimizer.step()`의 역할은 어떻게 다른가?
3. `CrossEntropyLoss` 앞에 Softmax를 또 넣지 않는 이유는 무엇인가?
4. `model.train()`과 `model.eval()`의 차이가 특히 중요한 레이어는 무엇인가?
5. 테스트 세트가 아니라 검증 세트로 조기 종료를 판단해야 하는 이유는 무엇인가?

### 정답 핵심

1. 여러 선형 변환의 합성은 하나의 선형 변환으로 정리되기 때문이다.
2. `backward()`는 기울기를 계산하고, `step()`은 그 기울기로 파라미터를 갱신한다.
3. `CrossEntropyLoss`가 logits를 받아 안정적으로 내부 처리하므로 중복 변환이 되기 때문이다.
4. Dropout이며, BatchNorm이 있다면 그것도 중요하다.
5. 테스트 세트는 모든 선택이 끝난 뒤 일반화 성능을 공정하게 평가하기 위해 남겨야 하기 때문이다.

---

## 실행 전 준비와 검증 상태

강의에서 제시한 의존성 설치 예시는 다음과 같다.

```bash
uv add torch torchvision matplotlib pandas scikit-learn ipykernel
```

설치 후에는 다음 명령으로 동일한 실습을 재현할 수 있다.

```bash
MPLBACKEND=Agg MPLCONFIGDIR=/private/tmp/pytorch-note-mpl \
  .venv/bin/python src/04_machine_learning/chapter04/2026-08-28_pytorch-dnn/run_fashion_mnist_dnn.py
```

검증 환경: `torch 2.13.0`, `torchvision 0.28.0`, CPU. 위 명령은 FashionMNIST를 `src/04_machine_learning/chapter04/data/`에 내려받고, 학습 곡선을 노트와 나란히 있는 `2026-08-28_pytorch-dnn/` 폴더에 생성한다. 원본 `src/04_machine_learning/chapter04/01.ipynb`는 변경하지 않았다.

### 파일을 이동할 때 그래프가 깨지지 않게 하는 방법

이 노트는 아래처럼 **노트와 보조 폴더가 같은 디렉터리에 있는 구조**를 전제로 한다.

```text
chapter04/
├── 2026-08-28_pytorch-dnn-and-training-loop.md
└── 2026-08-28_pytorch-dnn/
    ├── run_fashion_mnist_dnn.py
    └── 2026-08-28_fashion-mnist-dnn-learning-curve.png
```

Markdown의 이미지·링크에는 절대 경로(`/Users/...`)가 아니라 현재 Markdown 파일 기준의 상대 경로를 쓴다.

```markdown
![학습 곡선](2026-08-28_pytorch-dnn/2026-08-28_fashion-mnist-dnn-learning-curve.png)
```

따라서 다음 두 항목을 **항상 함께 이동**하면 경로를 고칠 필요가 없다.

1. `2026-08-28_pytorch-dnn-and-training-loop.md`
2. `2026-08-28_pytorch-dnn/` 폴더 전체

스크립트는 `__file__`을 기준으로 데이터·그래프 위치를 계산하도록 수정했다. 그러므로 터미널을 어느 폴더에서 열어도, 그래프는 스크립트가 있는 `2026-08-28_pytorch-dnn/` 폴더에 생성되고 FashionMNIST 데이터는 그 상위 `chapter04/data/`에 저장된다.
