import React from 'react';

export interface CourseCardProps {
    courseName: string;
    credit: number;
    isOnline: boolean;
}

export default function CourseCard({
    courseName,
    credit,
    isOnline,
}: CourseCardProps) {
    return (
        <>
            <h2 className="text-4xl">과목명: {courseName}</h2>
            <br />
            <h3 className="text-2xl">학점: {credit}</h3>
            <br />
            <h3 className="text-4xl text-red-300">
                {isOnline ? '온라인 강의' : '오프라인 강의'}
            </h3>
        </>
    );
}
