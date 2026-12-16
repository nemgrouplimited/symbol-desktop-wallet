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
import { Deadline, NamespaceId, NamespaceRegistrationTransaction, NetworkType, UInt64 } from 'symbol-sdk';
import { createStore } from '@MOCKS/Store';
import { ViewNamespaceRegistrationTransaction } from '@/core/transactions/ViewNamespaceRegistrationTransaction';
import { NetworkConfigurationModel } from '@/core/database/entities/NetworkConfigurationModel';
import { NamespaceModel } from '@/core/database/entities/NamespaceModel';

const store = createStore({});
const epochAdjustment = 1573430400;
describe('transactions/ViewNamespaceRegistrationTransaction', () => {
    const parentId = new NamespaceId('root');
    const createSubNamespace = (): NamespaceRegistrationTransaction =>
        NamespaceRegistrationTransaction.createSubNamespace(Deadline.create(epochAdjustment), 'sub', parentId, NetworkType.TEST_NET);

    const getItem = (view: ViewNamespaceRegistrationTransaction, key: string) => view.detailItems.find((item) => item.key === key);

    beforeEach(() => {
        const networkConfig = new NetworkConfigurationModel();
        Object.assign(networkConfig, { epochAdjustment, blockGenerationTargetTime: 30 });
        store.getters['network/networkConfiguration'] = networkConfig;
        store.getters['network/rentalFeeEstimation'] = {
            effectiveRootNamespaceRentalFeePerBlock: UInt64.fromUint(1),
            effectiveChildNamespaceRentalFee: UInt64.fromUint(1),
        };
    });

    describe('use() should', () => {
        test('show the parent namespace id in hex for a sub namespace, after its name', () => {
            // Arrange:
            store.getters['namespace/ownedNamespaces'] = [{ namespaceIdHex: parentId.toHex(), name: 'root' } as NamespaceModel];

            // Act:
            const view = new ViewNamespaceRegistrationTransaction(store, createSubNamespace());

            // Assert:
            expect(view.detailItems.map((item) => item.key)).toEqual([
                'namespace_name',
                'parent_namespace',
                'parent_namespace_id',
                'estimated_rental_fee',
            ]);
            expect(getItem(view, 'parent_namespace').value).toBe('root');
            expect(getItem(view, 'parent_namespace_id').value).toBe(parentId.toHex());
        });

        test('show the parent namespace id in hex when the parent is not an owned namespace', () => {
            // Arrange:
            store.getters['namespace/ownedNamespaces'] = [];

            // Act:
            const view = new ViewNamespaceRegistrationTransaction(store, createSubNamespace());

            // Assert:
            expect(getItem(view, 'parent_namespace_id').value).toBe(parentId.toHex());
        });

        test('not show a parent namespace id for a root namespace', () => {
            // Arrange:
            const rootNamespace = NamespaceRegistrationTransaction.createRootNamespace(
                Deadline.create(epochAdjustment),
                'root',
                UInt64.fromUint(2880),
                NetworkType.TEST_NET,
            );

            // Act:
            const view = new ViewNamespaceRegistrationTransaction(store, rootNamespace);

            // Assert:
            expect(view.detailItems.map((item) => item.key)).toEqual(['namespace_name', 'duration', 'estimated_rental_fee']);
        });
    });
});
