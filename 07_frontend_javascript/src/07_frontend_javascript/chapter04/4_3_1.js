const book = {};

book["title"] = "자바스크립트 기초";
book["price"] = 20_000;
book["quantity"] = 5;

book["getSum"] = function () {
    return this.price * this.quantity;
};

console.log(book);
console.log("book.getSum(): ", book.getSum());

book.price = 25_000;
console.log("book.getSum(): ", book.getSum());

delete book["quantity"];

console.log("book: ", book);


