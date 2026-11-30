// =====================================================
// 1. 화면에서 필요한 요소 찾아두기
// =====================================================
const todoForm = document.querySelector("#todoForm");
const todoInput = document.querySelector("#todoInput");
const addButton = document.querySelector("#addButton");
const todoList = document.querySelector("#todoList");
const todoTemplate = document.querySelector("#todoTemplate");
const emptyMessage = document.querySelector("#emptyMessage");
const clearButton = document.querySelector("#clearButton");
const progressText = document.querySelector("#progressText");
const progressBar = document.querySelector("#progressBar");
const todayText = document.querySelector("#todayText");

// =====================================================
// 2. 데이터 (할 일 목록 = 객체들의 배열)
//    예: [{ id: 1727671234567, text: '운동하기', done: false }]
// =====================================================
const STORAGE_KEY = "toss-todo-list";

// 브라우저에 저장된 게 있으면 꺼내 쓰고, 없으면 빈 배열로 시작
let todos = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

// 방금 추가한 할 일의 id (등장 효과를 이 항목에만 주려고 기억)
let newTodoId = null;

function saveTodos() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

// =====================================================
// 3. 화면 그리기: 데이터가 바뀔 때마다 이 함수 하나만 부르면 됨
// =====================================================
function render() {
    // 3-1. 목록을 비우고, 데이터대로 다시 채우기
    todoList.innerHTML = "";

    todos.forEach((todo) => {
        const item = todoTemplate.content.cloneNode(true); // 설계도 복사
        const li = item.querySelector("li");
        const checkbox = item.querySelector(".todo-check");
        const text = item.querySelector(".todo-text");

        li.dataset.id = todo.id; // 나중에 "몇 번 할 일인지" 찾을 때 사용
        checkbox.checked = todo.done;
        text.textContent = todo.text; // textContent: 입력한 글자를 글자 그대로 넣음 (안전)

        if (todo.id === newTodoId) {
            li.classList.add("is-new");
        }

        todoList.appendChild(item);
    });
    newTodoId = null;

    // 3-2. 숫자 계산
    const total = todos.length;
    const doneCount = todos.filter((todo) => todo.done).length;
    const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);

    // 3-3. 숫자를 화면에 반영
    progressText.textContent = `${total}개 중 ${doneCount}개 완료`;
    progressBar.style.width = `${percent}%`;

    emptyMessage.hidden = total > 0; // 할 일이 있으면 안내 문구 숨김
    clearButton.hidden = doneCount === 0; // 완료한 게 없으면 버튼 숨김
}

// 입력칸이 비어 있으면 추가 버튼 비활성화
function updateAddButton() {
    addButton.disabled = todoInput.value.trim() === "";
}

// =====================================================
// 4. 이벤트: 사용자가 무언가 했을 때
// =====================================================

// 4-1. 추가 (버튼 클릭, Enter 키 모두 submit 이벤트로 들어옴)
todoForm.addEventListener("submit", (event) => {
    event.preventDefault(); // form의 기본 동작(새로고침) 막기

    const text = todoInput.value.trim();
    if (text === "") return;

    const newTodo = { id: Date.now(), text: text, done: false };
    todos.push(newTodo);
    newTodoId = newTodo.id;

    saveTodos();
    render();

    todoInput.value = "";
    updateAddButton();
    todoInput.focus(); // 바로 다음 할 일을 입력할 수 있게
});

todoInput.addEventListener("input", updateAddButton);

// 4-2. 완료 체크 (li마다 이벤트를 달지 않고, 부모 ul 하나에만 = 이벤트 위임)
todoList.addEventListener("change", (event) => {
    if (!event.target.classList.contains("todo-check")) return;

    const id = Number(event.target.closest("li").dataset.id);
    const todo = todos.find((item) => item.id === id);
    todo.done = event.target.checked;

    saveTodos();
    render();
});

// 4-3. 삭제
todoList.addEventListener("click", (event) => {
    const deleteButton = event.target.closest(".todo-delete");
    if (!deleteButton) return;

    const id = Number(deleteButton.closest("li").dataset.id);
    todos = todos.filter((item) => item.id !== id); // 그 id만 빼고 새 배열로

    saveTodos();
    render();
});

// 4-4. 완료한 일 한꺼번에 지우기
clearButton.addEventListener("click", () => {
    todos = todos.filter((item) => !item.done);
    saveTodos();
    render();
});

// =====================================================
// 5. 처음 열었을 때
// =====================================================
todayText.textContent = new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
}); // 예: 9월 30일 수요일

render();
updateAddButton();
