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
import { Component, Vue } from 'vue-property-decorator';
import { mapGetters } from 'vuex';
import { LedgerService } from '@/services/LedgerService';
import { ProfileModel } from '@/core/database/entities/ProfileModel';
import { Signer } from '@/store/Account';
// child components
// @ts-ignore
import AccountNameDisplay from '@/components/AccountNameDisplay/AccountNameDisplay.vue';
// @ts-ignore
import ProtectedPrivateKeyDisplay from '@/components/ProtectedPrivateKeyDisplay/ProtectedPrivateKeyDisplay.vue';
// @ts-ignore
import ImportanceScoreDisplay from '@/components/ImportanceScoreDisplay/ImportanceScoreDisplay.vue';
// @ts-ignore
import AccountContactQR from '@/components/AccountContactQR/AccountContactQR.vue';
// @ts-ignore
import AccountAddressDisplay from '@/components/AccountAddressDisplay/AccountAddressDisplay.vue';
// @ts-ignore
import AccountPublicKeyDisplay from '@/components/AccountPublicKeyDisplay/AccountPublicKeyDisplay.vue';
// @ts-ignore
import AccountLinks from '@/components/AccountLinks/AccountLinks.vue';
// @ts-ignore
import AccountAliasDisplay from '@/components/AccountAliasDisplay/AccountAliasDisplay.vue';
// @ts-ignore
import AccountMetadataDisplay from '@/components/AccountMetadataDisplay/AccountMetadataDisplay.vue';
// @ts-ignore
import AccountMultisigGraph from '@/components/AccountMultisigGraph/AccountMultisigGraph.vue';

import { AccountModel, AccountType } from '@/core/database/entities/AccountModel';

import { AccountService } from '@/services/AccountService';
// @ts-ignore
import ModalFormProfileUnlock from '@/views/modals/ModalFormProfileUnlock/ModalFormProfileUnlock.vue';
// @ts-ignore
import ModalMetadataDisplay from '@/views/modals/ModalMetadataDisplay/ModalMetadataDisplay.vue';
import { MetadataModel } from '@/core/database/entities/MetadataModel';
// @ts-ignore
import ModalMetadataUpdate from '@/views/modals/ModalMetadataUpdate/ModalMetadataUpdate.vue';
// @ts-ignore
import ModalConfirm from '@/views/modals/ModalConfirm/ModalConfirm.vue';
@Component({
    components: {
        AccountNameDisplay,
        ProtectedPrivateKeyDisplay,
        ImportanceScoreDisplay,
        AccountContactQR,
        AccountLinks,
        AccountAddressDisplay,
        AccountPublicKeyDisplay,
        AccountAliasDisplay,
        AccountMetadataDisplay,
        AccountMultisigGraph,
        ModalFormProfileUnlock,
        ModalMetadataDisplay,
        ModalMetadataUpdate,
        ModalConfirm,
    },
    computed: {
        ...mapGetters({
            defaultAccount: 'app/defaultAccount',
            currentAccount: 'account/currentAccount',
            currentSigner: 'account/currentSigner',
            knownAccounts: 'account/knownAccounts',
            accountMetadataList: 'metadata/accountMetadataList',
            currentProfile: 'profile/currentProfile',
        }),
    },
})
export class AccountDetailsPageTs extends Vue {
    /**
     * Default account
     * @see {Store.Account}
     * @var {string}
     */
    public defaultAccount: string;

    public currentProfile: ProfileModel;
    public currentSigner: Signer;

    public metadataEntry: MetadataModel;
    /**
     * known accounts on current network
     * @type {AccountModel[]}
     */
    public knownAccounts: AccountModel[];

    /**
     * account metadata list
     * @type {MetadataModel[]}
     */
    public accountMetadataList: MetadataModel[];

    /**
     * Whether account is currently being unlocked
     * @var {boolean}
     */
    public isUnlockingAccount: boolean = false;

    /**
     * metadata detail modal visibility
     */
    public showMetadataDetailModal: boolean = false;

    /**
     * metadata detail modal visibility
     */
    public showUpdateMetadataModal: boolean = false;

    public showConfirmationModal = false;

    /**
     * Currently active account
     * @see {Store.Account}
     * @var {AccountModel}
     */
    public currentAccount: AccountModel;
    public readonly accountService: AccountService = new AccountService();

    public deleteAccountConfirmation() {
        this.showConfirmationModal = true;
    }

    /**
     * Error notification handler
     */
    private errorNotificationHandler(error: any) {
        if (error.message && error.message.includes('cannot open device with path')) {
            error.errorCode = 'ledger_connected_other_app';
        }
        if (error.errorCode) {
            switch (error.errorCode) {
                case 'NoDevice':
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_no_device');
                    return;
                case 'ledger_not_supported_app':
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_not_supported_app');
                    return;
                case 'ledger_connected_other_app':
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_connected_other_app');
                    return;
                case 'ledger_not_correct_account':
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_not_correct_account');
                    return;
                case 26628: // 0x6804: device locked (older firmware)
                case 21781: // 0x5515: device locked (newer firmware)
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_device_locked');
                    return;
                case 27904: // 0x6d00: Symbol app not open (older firmware)
                case 27906: // 0x6d02: Symbol app not open (dashboard, newer firmware)
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_not_opened_app');
                    return;
                case 'ledger_not_using_xym_app': // the reply is not a Symbol public key
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_not_using_xym_app');
                    return;
                case 27264: // 0x6a80: request data refused by the Symbol app
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_invalid_request');
                    return;
                case 27265: // 0x6a81: derivation path or network refused by the Symbol app
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_invalid_path');
                    return;
                case 27267: // 0x6a83: key derivation or signing failed on the device
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_device_error');
                    return;
                case 26369: // 0x6701: too many fields for the device review
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_too_many_fields');
                    return;
                case 27013:
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_user_reject_request');
                    return;
            }
        } else if (error.name) {
            switch (error.name) {
                case 'TransportOpenUserCancelled':
                    this.$store.dispatch('notification/ADD_ERROR', 'ledger_no_device_selected');
                    return;
            }
        }
    }

    public async showAddressLedger() {
        try {
            const networkType = this.currentProfile.networkType;
            const ledgerService = new LedgerService(networkType);
            const isAppSupported = await ledgerService.isAppSupported();
            if (!isAppSupported) {
                throw { errorCode: 'ledger_not_supported_app' };
            }
            const currentPath = this.currentAccount.path;
            const isOptinLedgerWallet = this.currentAccount.type === AccountType.LEDGER_OPT_IN;
            this.$store.dispatch('notification/ADD_SUCCESS', 'verify_device_information');
            const currentAccount = await this.accountService.getLedgerAccountByPath(
                this.currentProfile,
                networkType,
                currentPath,
                true,
                isOptinLedgerWallet,
            );
            const accountPublicKey = currentAccount.publicKey.toUpperCase();
            if (accountPublicKey === this.currentAccount.publicKey.toUpperCase()) {
                this.$store.dispatch('notification/ADD_SUCCESS', 'ledger_correct_account');
            } else {
                throw { errorCode: 'ledger_not_correct_account' };
            }
        } catch (error) {
            this.errorNotificationHandler(error);
        }
    }

    public async deleteAccount() {
        this.showConfirmationModal = false;
        if (this.currentAccount) {
            this.hasAccountUnlockModal = true;
            return;
        }
    }

    public get hasAccountUnlockModal(): boolean {
        return this.isUnlockingAccount;
    }

    public set hasAccountUnlockModal(f: boolean) {
        this.isUnlockingAccount = f;
    }

    public get hasAccountMultisigGraph(): boolean {
        return this.currentAccount.isMultisig || !!this.currentSigner.parentSigners?.length;
    }

    public get isLedger(): boolean {
        return this.currentAccount.type === AccountType.LEDGER || this.currentAccount.type === AccountType.LEDGER_OPT_IN;
    }

    public get isOptinAccount(): boolean {
        return this.currentAccount.type === AccountType.OPT_IN || this.currentAccount.type === AccountType.LEDGER_OPT_IN;
    }

    /**
     * When account is unlocked, the sub account can be created
     */
    public async onAccountUnlocked() {
        try {
            await this.$store.dispatch('account/DELETE_CURRENT_ACCOUNT', this.currentAccount);
        } catch (e) {
            this.$store.dispatch('notification/ADD_ERROR', 'An error happened, please try again.');
            console.error(e);
        }
    }
    openEditModal(value) {
        this.showUpdateMetadataModal = true;
        this.metadataEntry = value;
    }
}
