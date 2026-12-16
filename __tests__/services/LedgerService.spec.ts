/*
 * (C) Symbol Contributors 2026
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
import TransportWebUSB from '@ledgerhq/hw-transport-webusb';
import { NetworkType } from 'symbol-sdk';
import { LedgerService } from '@/services/LedgerService';

jest.mock('@ledgerhq/hw-transport-webusb', () => ({ __esModule: true, default: { create: jest.fn() } }));

const path = "m/44'/4343'/0'/0'/0'";

const mockTransport = (send: jest.Mock) =>
    (TransportWebUSB.create as jest.Mock).mockResolvedValue({ decorateAppAPIMethods: jest.fn(), send, close: jest.fn() });

describe('services/LedgerService', () => {
    describe('getAccount()', () => {
        test('throws the error code ledger_not_using_xym_app when the reply is not a 32-byte public key', async () => {
            // Arrange: the reply of an app that does not answer GET_PUBLIC_KEY with a key
            mockTransport(jest.fn().mockResolvedValue(Buffer.from('9000', 'hex')));
            const service = new LedgerService(NetworkType.MAIN_NET);

            // Act + Assert:
            await expect(service.getAccount(path, false, false)).rejects.toEqual({ errorCode: 'ledger_not_using_xym_app' });
        });

        const runStatusCodeTest = (statusCode: number) => {
            test(`throws the status code ${statusCode} (0x${statusCode.toString(16)}) of the device as the error code`, async () => {
                // Arrange:
                mockTransport(jest.fn().mockRejectedValue({ statusCode }));
                const service = new LedgerService(NetworkType.MAIN_NET);

                // Act + Assert:
                await expect(service.getAccount(path, false, false)).rejects.toEqual({ errorCode: statusCode });
            });
        };

        runStatusCodeTest(27264);
        runStatusCodeTest(27265);
        runStatusCodeTest(27267);
    });
});
