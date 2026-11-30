'use client'; // CSR

import { useState } from 'react';

export default function CounterPage(): React.JSX.Element {
    const [number, setNumber] = useState<number>(0);

    // function increase() {
    //     setNumber(number + 1);
    // }

    // function decrease() {
    //     setNumber(number - 1);
    // }

    let count = 0;
    const increase = () => {
        setNumber(number + 1);
        count++;

        console.log(count);
    };
    // const decrease = () => setNumber(number - 1);

    return (
        <>
            <h1 className="text-3xl text-red-300">{number}</h1>
            <button
                type="button"
                className="border bg-amber-200"
                onClick={() => setNumber(number - 1)}
            >
                -1
            </button>
            <button
                type="button"
                className="border bg-pink-300"
                onClick={increase}
            >
                +1
            </button>
        </>
    );
}
