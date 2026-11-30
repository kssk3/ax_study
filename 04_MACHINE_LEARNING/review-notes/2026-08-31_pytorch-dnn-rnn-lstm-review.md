# PyTorch DNN·임베딩·LSTM 복습

`01.ipynb`, `lesson1.ipynb`, `02.ipynb`는 서로 다른 데이터를 다루지만, 모두 **입력을 숫자로 준비하고 → 예측하고 → 오차를 이용해 가중치를 고치는** PyTorch 학습 흐름을 연습한다.

## 1. 전체 흐름: 이미지와 문장이 달라도 학습 원리는 같다

| 단계 | Fashion-MNIST 이미지 분류 | NSMC 영화 리뷰 감성 분류 |
| --- | --- | --- |
| 입력 | 28×28 흑백 의류 이미지 | 한국어 영화 리뷰 문장 |
| 숫자 준비 | `ToTensor()` 후 `Flatten()` | 토큰화 후 단어 번호화 및 패딩 |
| 특징 추출 | MLP의 은닉층과 `ReLU` | `Embedding`과 `LSTM` |
| 출력 | 10개 의류 클래스의 logit | 긍정일 원시 점수(logit) 1개 |
| 손실 함수 | `CrossEntropyLoss` | `BCEWithLogitsLoss` |
| 최종 판정 | 가장 큰 점수의 클래스 | Sigmoid 확률이 임계값 이상인지 |

```text
데이터 → DataLoader → 모델 순전파 → 손실 계산 → backward() → optimizer.step()
                         ↑                                │
                         └──── 다음 배치에서 더 나은 예측 ────┘
```

> ⭐️ 모델 종류가 바뀌어도 `loss.backward()`는 **무엇을 얼마나 고칠지 계산**하고, `optimizer.step()`은 그 결과로 **가중치를 실제 수정**한다는 역할은 같다.

## 2. 데이터 분할과 DataLoader

학습 데이터는 정답을 보며 모델을 고치는 연습 문제이고, 검증 데이터는 설정을 고르기 위한 모의고사이며, 테스트 데이터는 마지막 실전 시험이다.

```python
train_data, val_data = random_split(
    raw_train_data, [50_000, 10_000],
    generator=torch.Generator().manual_seed(42),
)

train_loader = DataLoader(train_data, batch_size=64, shuffle=True)
val_loader = DataLoader(val_data, batch_size=64, shuffle=False)
```

`shuffle=True`은 훈련 데이터에만 적용한다. 학습할 때 문제 순서를 섞어 특정 순서가 아니라 데이터의 특징을 배우게 하며, 검증·테스트는 결과를 안정적으로 비교하도록 섞지 않는다.

`random_split(..., manual_seed(42))`와 `train_test_split(..., random_state=42)`는 재실행해도 같은 데이터 분할을 얻도록 하는 장치다.

## 3. 이미지 분류: MLP가 사진을 판단하는 방법

Fashion-MNIST의 이미지 한 장은 `[1, 28, 28]` 모양이다. MLP는 이를 길이 784의 숫자 줄로 펴서 처리한다.

```text
[batch, 1, 28, 28]
        ↓ Flatten
[batch, 784]
        ↓ Linear(784 → 128 또는 256) → ReLU → Dropout
[batch, 128 또는 256]
        ↓ Linear(... → 10)
[batch, 10]  # 10개 클래스의 logits
```

```python
self.flatten = nn.Flatten()
self.hidden_layer = nn.Linear(28 * 28, 128)
self.relu = nn.ReLU()
self.dropout = nn.Dropout(p=0.2)
self.output_layer = nn.Linear(128, 10)
```

- `Linear`: 앞 층의 숫자들을 가중치와 편향으로 조합해 새 특징을 만든다.
- `ReLU`: 음수는 0, 양수는 그대로 통과시켜 모델이 복잡한 규칙을 학습하게 한다.
- `Dropout`: 학습 중 일부 뉴런을 무작위로 끄므로 특정 뉴런에만 의존하는 과적합을 줄인다.
- 마지막 출력 10개는 확률이 아니라 **logit**이다. 가장 큰 logit의 번호를 예측 클래스로 사용한다.

> ⭐️ `nn.CrossEntropyLoss()`에는 모델의 logit을 바로 넣는다. 모델 마지막에 `Softmax`를 따로 넣지 않는다. 손실 함수 내부가 안정적인 방식으로 확률 변환과 손실 계산을 처리한다.

## 4. 텍스트 분류: 문장을 신경망의 입력으로 바꾸는 방법

텍스트는 숫자가 아니므로 먼저 단어를 번호로 바꾼다. `02.ipynb`는 공백 단위로 단어를 나누고, 훈련 데이터에서 자주 등장한 단어 최대 19,998개에 번호를 부여한다.

| 번호 | 의미 |
| ---: | --- |
| `0` | `<PAD>`: 짧은 문장의 빈자리 |
| `1` | `<UNK>`: 단어 사전에 없는 단어 |
| `2` 이상 | 사전에 등록된 일반 단어 |

```python
tokens = text.split()
ids = [vocab.get(token, 1) for token in tokens[:max_len]]
ids += [0] * (max_len - len(ids))  # 남은 자리는 패딩
```

문장마다 길이가 다르므로 `max_len=32`로 길이를 맞춘다. 그러면 DataLoader는 `[batch, 32]` 모양의 단어 번호 텐서를 전달할 수 있다.

> ⭐️ 단순 공백 토큰화는 실습용으로 이해하기 쉽지만, 한국어의 조사·어미를 세밀하게 다루지 못한다. 실제 NLP에서는 형태소 분석 또는 서브워드 토크나이저를 고려한다.

## 5. 임베딩: 단어 번호를 의미 있는 숫자 묶음으로 바꾸기

원핫 인코딩은 단어가 20,000개라면 길이 20,000짜리 벡터에서 한 칸만 1이고 나머지는 0이다. 크고 희소하며 단어 간 유사성도 표현하지 못한다.

```text
원핫:     [0, 0, 0, ..., 1, ..., 0]
임베딩:   [0.12, -0.47, 0.83, ...]  # 예: 128개 실숫값
```

`nn.Embedding`은 단어 번호를 128차원 같은 짧은 **밀집 벡터**로 변환한다. 이 벡터의 값은 고정된 사전 지식이 아니라, 감성 분류 오차를 줄이는 동안 모델의 다른 가중치와 함께 학습된다.

```python
self.embedding = nn.Embedding(
    num_embeddings=vocab_size,
    embedding_dim=128,
    padding_idx=0,
)
```

`padding_idx=0`은 `<PAD>`의 임베딩을 학습 대상에서 제외해 빈자리가 의미 있는 단어처럼 취급되는 일을 줄인다. 모델을 만들 때는 사전 크기를 고정된 가정값보다 `len(vocab)`으로 전달하는 편이 안전하다.

## 6. LSTM: 앞의 단어를 기억하며 읽기

MLP는 입력을 한 번에 처리하지만, 문장은 단어의 순서가 의미를 바꾼다. LSTM은 앞 시점의 기억을 다음 시점으로 넘기며 문장을 순서대로 읽는다.

```text
단어 번호 [batch, 32]
       ↓ Embedding
단어 벡터 [batch, 32, 128]
       ↓ LSTM
각 시점의 기억 [batch, 32, 256]
       ↓ 마지막 기억 선택
문장 요약 [batch, 256]
       ↓ Dropout → Linear(256 → 1)
감성 logit [batch, 1]
```

LSTM은 기본 RNN이 긴 문장에서 초반 정보를 잊기 쉬운 문제를 줄이기 위해, 무엇을 버리고(Forget), 무엇을 저장하고(Input), 무엇을 내보낼지(Output) 정하는 게이트를 사용한다.

```python
embeds = self.embedding(x)
lstm_out, _ = self.lstm(embeds)
last_memory = lstm_out[:, -1, :]
logits = self.classifier(self.dropout(last_memory))
```

> ⭐️ `lstm_out[:, -1, :]`는 고정 길이 32의 마지막 위치를 고른다. 짧은 문장에서는 그 위치가 패딩 뒤일 수 있다. 실제 성능을 높이려면 실제 문장 길이를 추적해 마지막 실제 토큰의 상태를 고르거나 `pack_padded_sequence`을 사용한다.

## 7. 다중 분류와 이진 분류의 출력·손실 함수 비교

| 구분 | Fashion-MNIST | 영화 리뷰 |
| --- | --- | --- |
| 문제 | 10개 중 하나 선택 | 긍정/부정 둘 중 하나 |
| 모델 출력 | `[batch, 10]` logits | `[batch, 1]` logit |
| 손실 함수 | `nn.CrossEntropyLoss()` | `nn.BCEWithLogitsLoss()` |
| 평가 시 확률화 | 필수 아님 (`argmax`) | `torch.sigmoid()` 사용 |
| 예측 | `outputs.argmax(dim=1)` | `torch.sigmoid(outputs) >= threshold` |

```python
# 다중 분류: 가장 큰 점수의 클래스가 예측값
predicted = outputs.argmax(dim=1)

# 이진 분류: 평가할 때만 logit을 0~1 확률로 바꾼다.
probability = torch.sigmoid(outputs)
prediction = (probability >= 0.5).int()
```

> ⭐️ `BCEWithLogitsLoss`를 쓸 때도 모델의 `forward()` 안에 `Sigmoid()`를 넣지 않는다. 학습 중에는 logit을 그대로 손실 함수에 전달하고, 확률이 필요한 평가 단계에서만 `torch.sigmoid()`를 사용한다.

`02.ipynb`는 양성 판정 기준으로 `0.6`을 사용한다. 이는 0.5보다 긍정 판정을 더 엄격하게 만든다. 임계값은 관습적으로 정하지 말고 검증 데이터에서 목적(긍정을 놓치지 않기, 잘못된 긍정 줄이기 등)에 맞춰 비교한다.

## 8. 공통 학습 루프: 예측 → 채점 → 수정

```python
model.train()
for inputs, labels in train_loader:
    inputs, labels = inputs.to(device), labels.to(device)

    optimizer.zero_grad()
    outputs = model(inputs)
    loss = criterion(outputs, prepared_labels)
    loss.backward()
    optimizer.step()
```

| 코드 | 역할 |
| --- | --- |
| `model.train()` | Dropout 등 학습용 동작을 켠다. |
| `zero_grad()` | PyTorch에 누적된 이전 배치의 기울기를 지운다. |
| `model(inputs)` | 순전파로 예측값을 만든다. |
| `criterion(...)` | 예측과 **손실 함수 입력 규격에 맞춘 정답**의 차이를 계산한다. |
| `backward()` | 손실을 줄일 방향인 기울기를 계산한다. |
| `step()` | Adam이 기울기를 사용해 파라미터를 갱신한다. |

여기서 `prepared_labels`는 Fashion-MNIST에서는 정수형 `labels`이고, 영화 리뷰 이진 분류에서는 `labels.float().unsqueeze(1)`이다. 모델 출력과 정답의 모양·자료형을 손실 함수의 규격에 맞추는 것이 중요하다.

검증에서는 아래 두 가지를 항상 함께 사용한다.

```python
model.eval()
with torch.no_grad():
    outputs = model(inputs)
```

`eval()`은 Dropout을 끄고, `torch.no_grad()`는 기울기 계산을 생략해 평가를 안정적이고 가볍게 만든다.

## 9. 과적합을 다루는 조기 종료

훈련 손실은 계속 내려가도 검증 손실이 오르면 훈련 데이터를 외우기 시작한 것일 수 있다. 그래서 검증 손실이 가장 낮았던 가중치만 저장하고, `patience`번 연속 개선되지 않으면 학습을 멈춘다.

```python
if epoch_val_loss < best_val_loss:
    best_val_loss = epoch_val_loss
    patience_counter = 0
    torch.save(model.state_dict(), "best_model.pth")
else:
    patience_counter += 1
    if patience_counter >= patience:
        break
```

마지막에는 가장 좋았던 가중치를 다시 불러와 테스트 세트로 정확도를 계산한다. 테스트 결과를 본 뒤 학습률이나 모델 구조를 반복해서 바꾸면 테스트 세트에 맞춘 과적합이 생기므로, 설정 변경은 검증 세트로 결정한다.

## 10. 앞으로 LLM과 연결하기

이번 LSTM은 현대 LLM의 주력 구조는 아니며, LLM은 보통 Transformer를 사용한다. 하지만 아래 학습 뼈대는 그대로 이어진다.

```text
텍스트 → 토큰 번호 → 임베딩 → 문맥 처리 신경망 → logit → 손실 → 역전파
            │              │
         이번 실습       LLM에서는 Transformer
```

따라서 지금의 목표는 LSTM 코드를 암기하는 것이 아니라, **입력이 숫자가 되는 과정, 모델이 logit을 만드는 과정, 오차를 이용해 가중치가 바뀌는 과정**을 이해하는 것이다. 이 흐름을 알면 이후 Transformer·LLM 학습 코드도 같은 관점에서 읽을 수 있다.
