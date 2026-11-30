import React from 'react';
import { DeliveryUser } from '../page';

interface UserProfileProps {
    user: DeliveryUser;
}

export function StatusBadge(): React.JSX.Element {
    return <p className="text-lime-300">[활동중]</p>;
}

export default function UserProfile({
    user,
}: UserProfileProps): React.JSX.Element {
    return (
        <>
            <h2>{user.userName} </h2>
            <br />
            {user.isExpress && <StatusBadge />}
        </>
    );
}
