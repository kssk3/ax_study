import ProductItem from './ProductItem';


export default function ProductPage(): React.JSX.Element {
    return <ProductItem itemName="아이폰" itemPrice={20_000} />;
}

//             {
//                 // 한줄 주석
//             }
//             <dl // 주석
//             >
//                 <dt style={{ backgroundColor: 'black', color: 'orange' }}>
//                     상품명
//                 </dt>
//                 <dd>{itemName}</dd>
//             </dl>
//             <br />
//             {/* {isSoldOut ? <div>품절</div> : ''} */}
//             {isSoldOut && <div>품절!</div>}
//             <dl style={styles}>
//                 <dt>판매가</dt>
//                 <dd>{itemPrice}</dd>
//             </dl>
//         </>
//     );
// }
