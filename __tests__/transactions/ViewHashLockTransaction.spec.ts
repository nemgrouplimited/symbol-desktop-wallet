/*
 * (C) Symbol Contributors 2021
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and limitations under the License.
 *
 */
import {
    AggregateTransaction,
    Deadline,
    LockFundsTransaction,
    NetworkCurrencies,
    NetworkType,
    SignedTransaction,
    TransactionInfo,
    UInt64,
} from 'symbol-sdk';
import { createStore } from '@MOCKS/Store';
import { getTestAccount } from '@MOCKS/Accounts';
import { ViewHashLockTransaction } from '@/core/transactions/ViewHashLockTransaction';
import { NetworkConfigurationModel } from '@/core/database/entities/NetworkConfigurationModel';

const store = createStore({});
const epochAdjustment = 1573430400;
describe('transactions/ViewHashLockTransaction', () => {
    const generationHash = '57F7DA205008026C776CB6AED843393F04CD458E0AA2D9F1D5F31A402072B2D6';

    const createSignedAggregate = (): SignedTransaction => {
        const aggregateTransaction = AggregateTransaction.createBonded(Deadline.create(epochAdjustment, 48), [], NetworkType.TEST_NET, []);
        return getTestAccount('cosigner1').sign(aggregateTransaction, generationHash);
    };

    const createHashLock = (signedAggregate: SignedTransaction, transactionInfo?: TransactionInfo): LockFundsTransaction => {
        const hashLock = LockFundsTransaction.create(
            Deadline.create(epochAdjustment, 6),
            NetworkCurrencies.PUBLIC.currency.createRelative(10),
            UInt64.fromUint(5760),
            signedAggregate,
            NetworkType.TEST_NET,
        );
        // transactionInfo is set only on transactions read from the network
        return transactionInfo ? Object.assign(hashLock, { transactionInfo }) : hashLock;
    };

    beforeEach(() => {
        const networkConfig = new NetworkConfigurationModel();
        Object.assign(networkConfig, { epochAdjustment, blockGenerationTargetTime: 30 });
        store.getters['network/networkConfiguration'] = networkConfig;
    });

    describe('use() should', () => {
        test('populate hash lock transaction fields with the aggregate transaction hash when announced', () => {
            // Arrange:
            const signedAggregate = createSignedAggregate();
            const hashLock = createHashLock(signedAggregate, new TransactionInfo(UInt64.fromUint(2), 0, '1'));

            // Act:
            const view = new ViewHashLockTransaction(store, hashLock);

            // Assert:
            expect(view.detailItems.map((item) => item.key)).toEqual(['locked_mosaic', 'duration', 'aggregate_transaction_hash']);
            expect(view.detailItems[2].value).toBe(signedAggregate.hash);
        });

        test('not show the aggregate transaction hash before the transactions are signed', () => {
            // Arrange: the confirmation preview, built from an aggregate signed by a temporary account
            const hashLock = createHashLock(createSignedAggregate());

            // Act:
            const view = new ViewHashLockTransaction(store, hashLock);

            // Assert:
            expect(view.detailItems.map((item) => item.key)).toEqual(['locked_mosaic', 'duration']);
        });

        test('show the duration in blocks, then as a time', () => {
            // Arrange: 5760 blocks of 30 seconds
            const hashLock = createHashLock(createSignedAggregate());

            // Act:
            const view = new ViewHashLockTransaction(store, hashLock);

            // Assert:
            expect(view.detailItems[1].value).toBe('5760 blocks (2 d 0 h 0 m)');
        });
    });
});
