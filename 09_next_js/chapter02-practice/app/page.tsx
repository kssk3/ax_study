import React, { Fragment } from "react";

interface DeliveryUser {
    userName: string;
    isExpress: boolean;
    hasFreeShippingCoupon: boolean;
}
export default function Home(): React.JSX.Element {
    const user: DeliveryUser = {
        userName: "고길동",
        isExpress: true,
        hasFreeShippingCoupon: true,
    };

    return (
        <>
            <h1 className="text-3xl font-sans text-lime-500">
                {user.userName}의 정보입니다.
            </h1>
            <br />
            <div>
                <p className="underline text-red-500 font-mono">
                    {user.isExpress ? "당일 급송 배송" : "일반 택배 배송"}
                </p>
                <br />
                <p className="underline decoration-sky-500 font-serif">
                    {user.hasFreeShippingCoupon &&
                        "무료 배송 쿠폰 적용 대상입니다."}
                </p>
            </div>
        </>
    );
}

{
    /* <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
    <main className="p-10 font-sans">
        <h1 className="text-2xl font-bold mb-4">
            웹 코딩 스터디에 오신 것을 환영합니다!
        </h1>
        <p className="text-gray-600">
            서버에서 미리 완성되어 빠르게 전달된 메인 화면입니다.
        </p>
    </main>
</div>; */
}
