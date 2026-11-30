import Badge from './Badge';

interface Product {
    itemName: string;
    itemPrice: number;
}

export default function ProductItem(
    // { itemName, itemPrice, }
    props: Product,
): React.JSX.Element {
    // console.log('props: ', props);
    console.log(Object.getOwnPropertyDescriptors(props));
    const { itemName, itemPrice } = props;
    return (
        <>
            <dl>
                <dt>상품명</dt>
                {/* <dd>{props.itemName}</dd> */}
                <dd>
                    <Badge theme="dark">할인상품 </Badge>
                    {itemName}
                </dd>
            </dl>
            <br />
            <dl>
                <dt>판매가</dt>
                {/* <dd>{props.itemPrice}</dd> */}
                <dd>{itemPrice}</dd>
            </dl>
        </>
    );
}
