export const DOMAIN_MAPPING = {
  'QW-ACT-R1': {
    baseNode: 'img',
    hasCustomHandler: false,
    failed: { type: 'occurrence', name: 'img_fail', key: 'RULE_PROP_01' },
    passed: { type: 'occurrence', name: 'img_pass', key: 'RULE_PROP_01' }
  },
  'QW-ACT-R2': {
    baseNode: 'html',
    hasCustomHandler: false,
    failed: { type: 'presence', name: 'page_fail', key: 'RULE_BIN_02' },
    passed: { type: 'presence', name: 'page_pass', key: 'RULE_BIN_02' }
  }
};
