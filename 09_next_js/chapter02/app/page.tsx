// import Counter from './components/Counter';
// import Counter, { counterVar, counterVar2 as c2 } from './components/Counter';
import React from 'react'; // node_modules/react/index.js

import Counter, {
    counterVar,
    counterVar2 as c2,
} from '@/app/components/Counter';

import { Product } from '@/app/components/Counter';
// import { type Product } from '@/app/components/Counter'; 타입을 사용하는 모듈은 type 명시

console.log('counterVar: ', counterVar);
console.log('counterVar2: ', c2);

export default function Home() {
    return <Counter />;
}
