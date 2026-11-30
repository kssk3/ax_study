# From a runnable chain to a trustworthy RAG answer

**PASS** · Source comparison, local LCEL examples and recorded-score figure checked. Hosted output is historical evidence.

**Review date** · 2026-11-20

A campus assistant answers “100 won per day” when the retrieved library rule says “1,000 won per day.” The chain can run successfully, return valid JSON, and still give the wrong fee. Trace the data through three questions: What reaches the model? What can the application read from the response? Which claims does the evidence support?

## 1. Trace one input through LCEL

LangChain Expression Language (LCEL) connects steps with Python's pipe operator. Each step receives the preceding step's output. A shared runnable interface lets the caller change execution mode without rewriting the prompt or parser. The earlier chain-specific methods in the handout, such as `run` and `predict`, explain the motivation.

Try the same two operations in sequence and in parallel. Both examples below run locally without a model.

```python
from langchain_core.runnables import RunnableLambda, RunnableParallel

trim = RunnableLambda(str.strip)
length = RunnableLambda(len)
print((trim | length).invoke(" fee "))
print(RunnableParallel(clean=trim, size=length).invoke(" fee "))
```

Local output

```text
3
{'clean': 'fee', 'size': 5}
```

The parallel branches both see the original five characters. The sequential length step sees the three characters left by the trim. In notebook 01, wrapping the first function allows the right-hand ordinary function to be coerced during composition. Notebook 02 obtains the same interface by decorating the first function with `@chain`. Use a decorated function when a branch needs ordinary Python control flow, as in the handout's technical-versus-general prompt selector.

| Work to perform | Synchronous / asynchronous entry | What to expect |
| --- | --- | --- |
| One complete answer | `invoke` / `ainvoke` | One output for one input |
| Same chain, several questions | `batch` / `abatch` | One output per input, in input order |
| Consume an answer incrementally | `stream` / `astream` | Chunks whose granularity depends on the steps. A buffering step can delay output. |
| Inspect intermediate activity | `astream_events(..., version="v2")` | Events from individual steps. The handout filters `on_chat_model_stream` and reads the chunk from the event data. |

### Keep the question available after retrieval

For a string input, a parallel mapping such as `{"context": retriever, "question": RunnablePassthrough()}` routes the original string to both branches. Composing this mapping with a runnable prompt turns the mapping into a parallel step. For a dictionary input, `RunnablePassthrough.assign` carries existing fields forward and computes a field from that dictionary. Here the mock retrieval step always returns the same rule.

```python
from langchain_core.runnables import RunnablePassthrough

enrich = RunnablePassthrough.assign(context=lambda row: "Daily fee: 1,000 won")
print(enrich.invoke({"question": "What is the daily fee?"}))
```

Local output

```text
{'question': 'What is the daily fee?', 'context': 'Daily fee: 1,000 won'}
```

In the handout the enriched dictionary fills a prompt. A model with a fallback produces a message, then `StrOutputParser` exposes the text. That example's retriever returns two fixed passages regardless of query. It demonstrates wiring. Retrieval quality requires a query-dependent corpus and relevant test questions.

### Retry a transient failure

A retry calls the same operation again after an eligible exception. A fallback gives another runnable the chance to handle the input after an eligible failure. Place the wrapper around the step that may fail so an attempt does not repeat earlier work unnecessarily. This standalone repair of notebook 07 intentionally fails twice.

```python
from langchain_core.runnables import RunnableLambda

attempts = 0

def lookup(question):
    global attempts
    attempts += 1
    if attempts < 3:
        raise ConnectionError("temporary failure")
    return question

resilient = RunnableLambda(lookup).with_retry(
    retry_if_exception_type=(ConnectionError,),
    stop_after_attempt=3,
    wait_exponential_jitter=False,
)
print(resilient.invoke("fee"), attempts)
```

Local output

```text
fee 3
```

The initial call counts toward the three attempts. A different exception, such as a validation error, falls outside this retry filter. The global counter is a single-call teaching fixture.

## 2. Choose an output contract

| Notebook and input | Returned value in the recorded output | What the consumer can rely on |
| --- | --- | --- |
| 01 · Broken keyboard inquiry | JSON text from `StrOutputParser`, then a dictionary from `json.loads` | JSON mode requests an object. Parsing exposes keys. The consumer must still check required fields and types. Literal JSON braces in the prompt template are doubled. |
| 02 · Receipt with two purchases | Dictionary from `with_structured_output(receipt_schema)` | The schema describes nested `store_info`, an `items` array, and an enumerated payment method. Each item requires a name, quantity and unit price. Provider enforcement depends on the method and schema support. |
| 03 · Same receipt | A `ReceiptAnalysis` instance from `with_structured_output(ReceiptAnalysis)` | Nested Pydantic models give attribute access and local field validation. The field is named `store` here. An omitted branch defaults to `None`. |

Read the recorded first item's unit price as `result["items"][0]["price"]` in notebook 02 and `result.items[0].price` in notebook 03. Both represent 25,000 won. For the shop name, the access paths also change names: `result["store_info"]["store_name"]` becomes `result.store.store_name`. A consumer migrating between the examples must change both the access style and the field name.

The recorded mouse quantity is 2 and its unit price is 25,000 won. The cable costs 12,000 won for one. From those fields the subtotal is 62,000 won. A field of type integer can hold 2 or 20, so a schema-valid quantity can still disagree with the receipt. Check the receipt when factual fidelity matters.

## 3. Diagnose a generated answer

First inspect the passages actually supplied to the model. If the relevant passage is missing, investigate retrieval before blaming generation. Chapter 07-06 supplies the evidence in each case, which makes a comparison with the generated answer possible.

| Campus case | Evidence and candidate response | Diagnostic action |
| --- | --- | --- |
| Festival | Passage names IU. The answer introduces two other performers. | Mark the unsupported names. A contradiction can also indicate ignored context. The text alone does not reveal the model's internal cause. |
| Library fee | Current rule says 1,000 won per day. The answer uses the old 100-won amount. | Require the amount and effective rule to agree with the passage. A topically relevant answer can still give the wrong number. |
| Dining hours | The question requests one line. The answer expands the schedule into a verbose explanation. | Check the actual formatting requirement separately from support for each time. One physical line and one concise sentence are different checks. |
| Gym | The passage and answer agree on 24-hour access. | Keep it as a control. A stricter prompt should still answer a supported question. |

The lesson builds an `EvaluationDataset` from questions, retrieved passage lists and generated responses. Its Ragas setup gives the faithfulness judge an LLM and the relevancy evaluator an LLM and embeddings. **Faithfulness** asks how much of the answer's factual content the passages support. **Answer relevancy** estimates how directly the answer addresses the question. Neither metric directly tests a one-line requirement.

In 07-06, either score below 0.8 sends a row to a diagnostic prompt for a verdict, reason and proposed fix. The threshold selects cases for inspection. Keep the original row identity when exporting diagnoses to `generation_failure_analysis_report.csv`. The example enables `raise_exceptions=True` to expose evaluation errors. Its mock Vertex AI modules are an environment-specific import workaround. The lesson uses a uv environment, notebook kernel and configured model credentials for hosted steps.

## 4. Compare a prompt revision on matched questions

Chapter 07-07 generates fresh baseline and revised answers using the same questions and passages. The four handcrafted answers from 07-06 are a separate diagnostic dataset. For example, **both** 07-07 library answers already contain the correct fee. The revised version removes extra prose.

The revised instructions ask for facts grounded in the supplied passages, a concise sentence when the user requests a summary, and abstention when the documents lack the answer. Keep the model, context, evaluation setup and row pairing fixed when comparing prompts. Each evaluation row holds the question, a list of contexts, the response and a reference answer. The lesson exports paired scores to `regression_evaluation_report.csv`.

![Paired baseline and revised scores for the festival, library fee, dining hall and gym cases](assets/2026-11-20_lcel-structured-output-and-rag-regression/matched-scores.png)

*Chapter 07-07's recorded scores, rounded to three decimals. Read across one case before comparing cases. In the gym row, faithfulness stays at 1.000 while relevancy falls from 0.243135 to 0.202818.*

Festival and library faithfulness rise, and the dining row is unchanged on both metrics. The gym example deserves inspection even though its answer is grounded and concise. Four recorded cases and a model judge cannot establish a general performance gain or explain why a score moved. Inspect the exact answers alongside the scores. A temperature setting of zero does not establish objective grading.

## 5. Corrections to remember

- **Operator dispatch.** Notebook 01 labels `run_a | func_b` with `__ror__`. Its runnable is on the left, so `__or__` handles this expression. The reflected route applies to examples such as a mapping on the left and a runnable on the right when the left operand defers.
- **Retry exercise.** Notebook 07 is missing a comma between the keyword arguments, calls a runnable method on a plain function, and leaves the counter uninitialized. The standalone repair above addresses all three.
- **Judge identity and inputs.** The 07-06 prose names a different judge from the code's `gpt-4o-mini`. Its diagnostic prompt mentions a reference answer, but its supplied variables are question, contexts and generated answer. To judge against a reference, supply it explicitly.
- **Filtered report alignment.** The 07-06 loop produces one report per selected row, then assigns that list to the full frame. If only two of four rows qualify, the lengths differ. Attach reports to the selected frame or assign by original row identity in the full frame.
- **Abstention condition.** Rule 3 in the 07-07 prompt literally includes information that *can* be verified among reasons to abstain. Use “If the provided passages do not contain enough evidence, say so.” Pair an answerable fee question with an unsupported question about payment deadlines to test both directions.

## 6. Test yourself

1. Replace the input in the first example with a single space. What do the two length operations return?

<details><summary>Answer</summary>

The sequence returns 0 after trimming. The parallel length branch receives the original space and returns 1.

</details>

2. The application reads a valid receipt object with quantity 20 for the mouse. Which check catches the error?

<details><summary>Answer</summary>

Compare the quantity with the source receipt, which says 2. An integer type check accepts 20.

</details>

3. A new prompt reaches perfect faithfulness on the four cases. What evidence would you still inspect before accepting it?

<details><summary>Answer</summary>

Inspect each matched answer and its relevancy score, especially the gym control. Independently check the requested summary format and exercise the abstention rule on both supported and unsupported questions.

</details>

## Sources and verification

All three standalone examples matched their displayed outputs with langchain-core 1.8.3. The one-space self-check was also executed. The local LCEL examples above are adaptations. The structured-output examples and all plotted scores come from saved notebook or handout output. No hosted generation, judging or embedding calls were rerun.

- [LCEL handout](../chapter06_07/docs/11-20/LCEL.md), [generation diagnosis](../chapter06_07/docs/11-20/rag-07-06.md), [regression experiment](../chapter06_07/docs/11-20/rag-07-07.md)
- Runnable notebooks: [composition](../chapter06_07/src/runnables/01.ipynb), [decorator](../chapter06_07/src/runnables/02.ipynb), [parallel branches](../chapter06_07/src/runnables/03.ipynb), [retry draft](../chapter06_07/src/runnables/07.ipynb)
- Structured-output notebooks: [JSON text](../chapter06_07/src/stuctured_output/01.ipynb), [dictionary schema](../chapter06_07/src/stuctured_output/02.ipynb), [Pydantic model](../chapter06_07/src/stuctured_output/03.ipynb)
