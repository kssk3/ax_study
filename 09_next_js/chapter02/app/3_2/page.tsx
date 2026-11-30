import React from 'react';
import BookCard, { type BookCardProps } from './components/BookCard';
import CourseCard from './components/CourseCard';

export interface DeliveryUser {
    userName: string;
    isExpress: boolean;
    hasFreeShippingCoupon: boolean;
}

export default function Home(): React.JSX.Element {
    const book: BookCardProps = {
        title: '리액트 첫 걸음',
        price: 27_000,
        isAvailable: true,
    };

    return (
        <>
            <CourseCard courseName="철학" credit={44} isOnline={false} />
            <br />
            <CourseCard courseName="미학" credit={43} isOnline={true} />
        </>
    );
}
