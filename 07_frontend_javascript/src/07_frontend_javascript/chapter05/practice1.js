function createPiggyBank() {
    let balance = 0;

    function deposit(amount) {
        balance += amount;
    }

    function getBalance() {
        return balance;
    }

    return { deposit, getBalance };
}

myPiggyBank = new createPiggyBank();
console.log("myPiggyBank: ", myPiggyBank);

// console.log(typeof myPiggyBank);
// console.log(typeof myPiggyBank.deposit());

myPiggyBank.deposit(1500);
console.log("myPiggyBank.balance: ", myPiggyBank.getBalance());
