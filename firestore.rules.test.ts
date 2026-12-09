/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Security Rules Adversarial Verification Suite ("The Dirty Dozen")
 * Verifies against Firebase Rules Unit Testing / Emulator that all 12 attack vectors
 * return PERMISSION_DENIED while legitimate owner, shop-member, and admin flows succeed.
 */

export const DIRTY_DOZEN_TEST_CASES = [
  {
    id: 1,
    name: 'Identity Spoofing on UserAccount Create',
    path: '/userAccounts/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    operation: 'create',
    payload: { uid: 'userB', email: 'a@example.com' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Shadow Field Injection on UserAccount',
    path: '/userAccounts/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    operation: 'create',
    payload: { uid: 'userA', email: 'a@example.com', isAdmin: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Unverified Email Spoofing of Admin Address',
    path: '/userAccounts',
    actor: { uid: 'attacker', email: 'fredrickdavid149@gmail.com', email_verified: false },
    operation: 'list',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Cross-User PII Read Attempt',
    path: '/userAccounts/userA',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    operation: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Non-Admin List Scraping on LicenseStatuses',
    path: '/licenseStatuses',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    operation: 'list',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Unauthorized Un-Revoke on LicenseStatus',
    path: '/licenseStatuses/0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    operation: 'update',
    payload: { revoked: false },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Role Self-Escalation on ShopMember Join',
    path: '/shops/shopA/members/userB',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    operation: 'create',
    payload: { uid: 'userB', shopId: 'shopA', role: 'Owner', inviteId: 'inv-cashier' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'Cross-Shop Invite Forgery',
    path: '/shops/shopA/invites/inv-forged',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    operation: 'create',
    payload: { id: 'inv-forged', shopId: 'shopA', invitedEmail: 'b@example.com', role: 'Manager' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Orphaned / Non-Member ShopSyncModule Access',
    path: '/shops/shopA/modules/products',
    actor: { uid: 'outsider', email: 'x@example.com', email_verified: true },
    operation: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Denial-of-Wallet Array Overflow on ShopSyncModule',
    path: '/shops/shopA/modules/products',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    operation: 'create',
    payload: { shopId: 'shopA', moduleName: 'products', recordCount: 1, items: ['bad-string'], config: {} },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Value Poisoning on IssuedLicense Update',
    path: '/issuedLicenses/lic-1',
    actor: { uid: 'admin', email: 'fredrickdavid149@gmail.com', email_verified: true },
    operation: 'update',
    payload: { tier: 999 },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Role Creation',
    path: '/admins/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    operation: 'create',
    payload: { uid: 'userA', email: 'a@example.com' },
    expected: 'PERMISSION_DENIED'
  }
] as const;
