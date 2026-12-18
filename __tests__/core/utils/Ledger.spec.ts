import {
    AggregateTransaction,
    AggregateTransactionCosignature,
    Deadline,
    Mosaic,
    MosaicId,
    NetworkType,
    PlainMessage,
    TransactionInfo,
    TransferTransaction,
    UInt64,
} from 'symbol-sdk';
import { account1, account2 } from '@MOCKS/Accounts';
import { SymbolLedger } from '@/core/utils/Ledger';

// 5 levels: the first packet holds 1 + 5 * 4 bytes of path and up to 234 bytes of data
const path = "m/44'/4343'/0'/0'/0'";
const pathPrefixSize = 1 + 5 * 4;
const firstChunkSize = 255 - pathPrefixSize;
const signatureResponse = Buffer.concat([Buffer.alloc(64, 0xab), Buffer.from('9000', 'hex')]);

const createLedger = () => {
    const transport = {
        decorateAppAPIMethods: jest.fn(),
        // send(cla, ins, p1, p2, data): 0x9000 while more packets follow, then the signature
        send: jest.fn<Promise<Buffer>, [number, number, number, number, Buffer]>((...[, , p1]) =>
            Promise.resolve(p1 & 0x80 ? Buffer.from('9000', 'hex') : signatureResponse),
        ),
    };
    return { ledger: new SymbolLedger(transport, 'XYM'), transport };
};

const getPackets = (transport: ReturnType<typeof createLedger>['transport']) =>
    transport.send.mock.calls.map(([cla, ins, p1, p2, data]) => ({ cla, ins, p1, p2, data }));

// The data of all packets, without the BIP32 path at the start of the first one
const getSentData = (packets: ReturnType<typeof getPackets>) =>
    Buffer.concat(packets.map((packet, index) => (index === 0 ? packet.data.slice(pathPrefixSize) : packet.data)));

const createAggregate = (cosignatureCount: number): AggregateTransaction => {
    const innerTransactions = [1, 2].map((amount) =>
        TransferTransaction.create(
            Deadline.createFromDTO('1'),
            account2.address,
            [new Mosaic(new MosaicId('6BED913FA20223F8'), UInt64.fromUint(amount))],
            PlainMessage.create('hello'),
            NetworkType.TEST_NET,
        ).toAggregate(account1.publicAccount),
    );
    const cosignatures = Array.from(
        { length: cosignatureCount },
        () => new AggregateTransactionCosignature('C'.repeat(128), account2.publicAccount),
    );
    return AggregateTransaction.createBonded(
        Deadline.createFromDTO('1'),
        innerTransactions,
        NetworkType.TEST_NET,
        cosignatures,
        UInt64.fromUint(100),
    );
};

describe('core/utils/Ledger', () => {
    describe('ledgerMessageHandler()', () => {
        const sendData = async (dataSize: number, cosign: boolean) => {
            // Arrange:
            const { ledger, transport } = createLedger();
            const rawTx = Buffer.from(Array.from({ length: dataSize }, (_, index) => index % 256));

            // Act:
            const response = await (ledger as any).ledgerMessageHandler(path, rawTx, false, false, cosign);

            // Assert: the packets carry the data in order, and the response is the reply to the last one
            const packets = getPackets(transport);
            expect(getSentData(packets)).toEqual(rawTx);
            expect(response).toEqual(signatureResponse);
            return packets.map((packet) => packet.p1);
        };

        const runP1Test = (description: string, dataSize: number, expectedP1: number[], cosign: boolean = false) => {
            const request = cosign ? 'a cosignature request' : 'a transaction request';
            test(`sets the P1 flags of ${request} when ${description} (${dataSize} bytes)`, async () => {
                // Act:
                const p1 = await sendData(dataSize, cosign);

                // Assert:
                expect(p1).toEqual(expectedP1);
            });
        };

        runP1Test('the data fits in the first packet with room left', 100, [0x00]);
        runP1Test('the data fills the first packet exactly', firstChunkSize, [0x00]);
        runP1Test('one byte goes to a second packet', firstChunkSize + 1, [0x80, 0x01]);
        runP1Test('the data fills two packets exactly', firstChunkSize + 255, [0x80, 0x01]);
        runP1Test('one byte goes to a third packet', firstChunkSize + 255 + 1, [0x80, 0x81, 0x01]);
        runP1Test('the data fills three packets exactly', firstChunkSize + 2 * 255, [0x80, 0x81, 0x01]);

        // The cosign bit 0x02 is set on the first packet only
        runP1Test('the data fits in the first packet with room left', 100, [0x02], true);
        runP1Test('the data fills the first packet exactly', firstChunkSize, [0x02], true);
        runP1Test('one byte goes to a second packet', firstChunkSize + 1, [0x82, 0x01], true);
        runP1Test('the data fills two packets exactly', firstChunkSize + 255, [0x82, 0x01], true);
        runP1Test('one byte goes to a third packet', firstChunkSize + 255 + 1, [0x82, 0x81, 0x01], true);
        runP1Test('the data fills three packets exactly', firstChunkSize + 2 * 255, [0x82, 0x81, 0x01], true);
    });

    describe('signCosignatureTransaction()', () => {
        const generationHash = '57F7DA205008026C776CB6AED843393F04CD458E0AA2D9F1D5F31A402072B2D6';

        // An aggregate as it comes from the network: signed by account1 (the initiator), with its hash and cosignatures
        const createSignedAggregate = (cosignatureCount: number) => {
            const signedTransaction = account1.sign(createAggregate(0), generationHash);
            // payload: size (4 B), reserved (4 B), signature (64 B), signer public key (32 B), reserved (4 B), aggregate data
            const payload = Buffer.from(signedTransaction.payload, 'hex');
            const unsigned = createAggregate(cosignatureCount);
            const aggregate = new AggregateTransaction(
                unsigned.networkType,
                unsigned.type,
                unsigned.version,
                unsigned.deadline,
                unsigned.maxFee,
                unsigned.innerTransactions,
                unsigned.cosignatures,
                payload.slice(8, 72).toString('hex').toUpperCase(),
                account1.publicAccount,
                new TransactionInfo(UInt64.fromUint(0), 0, '', undefined, undefined, signedTransaction.hash),
            );
            return { aggregate, hash: signedTransaction.hash, aggregateData: payload.slice(108) };
        };

        const runCosignatureRequestTest = (cosignatureCount: number) => {
            test(`sends a cosignature request for an aggregate with ${cosignatureCount} cosignatures`, async () => {
                // Arrange:
                const { aggregate, hash, aggregateData } = createSignedAggregate(cosignatureCount);
                const { ledger, transport } = createLedger();

                // Act:
                const cosignature = await ledger.signCosignatureTransaction(path, aggregate, generationHash, account2.publicKey, false);

                // Assert: SIGN packets, the first one with the cosign bit
                const packets = getPackets(transport);
                packets.forEach((packet) => expect(packet.ins).toEqual(0x04));
                expect(packets[0].p1 & 0x02).toEqual(0x02);

                // the data after the path: initiator signature (64 B), initiator public key (32 B), generation hash (32 B),
                // then the aggregate data without the cosignatures
                const sentData = getSentData(packets);
                expect(sentData.slice(0, 64)).toEqual(Buffer.from(aggregate.signature, 'hex'));
                expect(sentData.slice(64, 96)).toEqual(Buffer.from(account1.publicKey, 'hex'));
                expect(sentData.slice(96, 128)).toEqual(Buffer.from(generationHash, 'hex'));
                expect(sentData.slice(128)).toEqual(aggregateData);

                // the cosignature carries the signature from the device
                expect(cosignature.parentHash).toEqual(hash);
                expect(cosignature.signature).toEqual('ab'.repeat(64));
                expect(cosignature.signerPublicKey).toEqual(account2.publicKey);
            });
        };

        runCosignatureRequestTest(0);
        runCosignatureRequestTest(2);
    });

    describe('getAccount()', () => {
        const publicKey = Buffer.alloc(32, 0xcd);
        const statusOk = Buffer.from('9000', 'hex');

        const createAccountLedger = (response: Buffer) => {
            const transport = {
                decorateAppAPIMethods: jest.fn(),
                send: jest.fn().mockResolvedValue(response),
            };
            return new SymbolLedger(transport, 'XYM');
        };

        test('returns the public key of a reply with a 32-byte key', async () => {
            // Arrange:
            const ledger = createAccountLedger(Buffer.concat([Buffer.from([32]), publicKey, statusOk]));

            // Act:
            const result = await ledger.getAccount(path, NetworkType.MAIN_NET, false, false, false);

            // Assert:
            expect(result.publicKey).toEqual(publicKey.toString('hex'));
        });

        const runNotSymbolKeyTest = (description: string, response: Buffer) => {
            test(`throws ledger_not_using_xym_app when ${description}`, async () => {
                // Arrange:
                const ledger = createAccountLedger(response);

                // Act + Assert:
                await expect(ledger.getAccount(path, NetworkType.MAIN_NET, false, false, false)).rejects.toEqual({
                    id: 'ledger_not_using_xym_app',
                });
            });
        };

        runNotSymbolKeyTest('the reply holds only the status word', statusOk);
        runNotSymbolKeyTest('the key length is 31', Buffer.concat([Buffer.from([31]), publicKey.slice(0, 31), statusOk]));
        runNotSymbolKeyTest('the key length is 33', Buffer.concat([Buffer.from([33]), publicKey, Buffer.from([0]), statusOk]));
        runNotSymbolKeyTest('the key length is 65', Buffer.concat([Buffer.from([65]), Buffer.alloc(65, 0x04), statusOk]));
    });

    describe('getAggregateData()', () => {
        test('returns the data from the version byte to the end of the embedded transactions', () => {
            // Arrange:
            const rawPayload = createAggregate(0).serialize();

            // Act:
            const data = SymbolLedger.getAggregateData(rawPayload);

            // Assert:
            // without cosignatures, that is the whole payload after the signer public key
            expect(data).toEqual(rawPayload.slice(216));
        });

        test('leaves out the cosignatures', () => {
            // Arrange:
            const rawPayload = createAggregate(2).serialize();

            // Act:
            const data = SymbolLedger.getAggregateData(rawPayload);

            // Assert:
            expect(data).toEqual(createAggregate(0).serialize().slice(216));
        });

        test('refuses a payload that ends before the payload size', () => {
            // Arrange:
            // 150 bytes, the payload size is at bytes 160 to 163
            const rawPayload = createAggregate(0).serialize().slice(0, 300);

            // Act + Assert:
            expect(() => SymbolLedger.getAggregateData(rawPayload)).toThrow();
        });
    });
});
