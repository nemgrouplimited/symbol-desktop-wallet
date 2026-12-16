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
// external dependencies
import { HashLockTransaction } from 'symbol-sdk';
// internal dependencies
import { TransactionView } from './TransactionView';
import { AttachedMosaic } from '@/services/MosaicService';
import { TransactionDetailItem } from '@/core/transactions/TransactionDetailItem';
import { NetworkConfigurationModel } from '@/core/database/entities/NetworkConfigurationModel';
import { TimeHelpers } from '@/core/utils/TimeHelpers';
import i18n from '@/language';

// eslint-disable-next-line max-len
export class ViewHashLockTransaction extends TransactionView<HashLockTransaction> {
    /**
     * Displayed items
     */
    protected resolveDetailItems(): TransactionDetailItem[] {
        const attachedMosaic: AttachedMosaic = {
            id: this.transaction.mosaic.id,
            mosaicHex: this.transaction.mosaic.id.toHex(),
            amount: this.transaction.mosaic.amount.compact(),
        };
        const items: TransactionDetailItem[] = [
            {
                key: `locked_mosaic`,
                value: attachedMosaic,
                isMosaic: true,
            },
            { key: 'duration', value: this.formatDuration() },
        ];
        // Before the transactions are signed (the confirmation preview), the hash lock locks the hash of an aggregate signed
        // by a temporary account: the aggregate that is announced gets another hash, so the hash is shown only once announced
        if (this.info) {
            items.push({
                key: 'aggregate_transaction_hash',
                value: this.transaction.hash,
            });
        }
        return items;
    }

    /**
     * The duration in blocks, as signed, then as a time, as a Ledger device shows it
     */
    private formatDuration(): string {
        const durationInBlocks = this.transaction.duration.compact();
        const networkConfiguration: NetworkConfigurationModel = this.$store.getters['network/networkConfiguration'];
        const relativeTime = TimeHelpers.durationToRelativeTime(durationInBlocks, networkConfiguration.blockGenerationTargetTime).trim();
        return `${durationInBlocks} ${i18n.t('blocks')} (${relativeTime})`;
    }
}
