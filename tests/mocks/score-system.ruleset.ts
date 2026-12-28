export const ruleset = {
  'TEST_PROP': {
    type: 'prop',
    score: 10,
    trust: '1',
    dis: '5',
    elem: 'all_elements',
    test: 'error_elements'
  },
  'TEST_DECR': {
    type: 'decr',
    score: 10,
    trust: '0.8',
    dis: '55',
    top: 5,
    steps: 2,
    test: 'error_elements'
  },
  'TEST_BINARY': {
    type: 'true',
    score: 10,
    trust: '1',
    dis: '000',
    elem: 'all_elements',
    test: 'ok_elements'
  },
  'TEST_WARNING': {
    result: 'warning',
    type: 'true'
  }
};
