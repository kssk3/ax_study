export interface BookCardProps {
    title: string;
    price: number;
    isAvailable: boolean;
}

export default function BookCard({ title, price, isAvailable }: BookCardProps) {
    return (
        <>
            <h1 className="text-3xl text-red-400">
                도서 제목: {title}, 가격: {price}
            </h1>
            <p className="text-shadow-amber-400">
                {isAvailable ? '대출 가능' : '대출 중'}
            </p>
        </>
    );
}
