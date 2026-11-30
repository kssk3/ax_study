const waitingList = ["철수", "영수", "영희"];

waitingList.push("지수");

waitingList.unshift("정우");

const subList = waitingList.slice(0, 3);

console.log(waitingList);
// [ '정우', '철수', '영수', '영희', '지수' ]
console.log(subList);
// [ '정우', '철수', '영수' ]

const joinedWaitingList = waitingList.join(" / ");
console.log(typeof joinedWaitingList);
console.log(joinedWaitingList);
console.log("대기인원: ", waitingList.length);
