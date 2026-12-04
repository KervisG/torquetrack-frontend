import { describe, expect, it } from 'vitest'

import { matchesCustomerSearch } from './match-customer'
import type { AdminCustomer } from './types'

const cesar: AdminCustomer = {
  id: 'C_CESAR',
  number: 'C10007',
  email: 'cesar@example.com',
  name: 'César García',
  company: 'CG Diesel',
  phone: '555-0199',
  address1: '',
  address2: '',
  city: '',
  state: '',
  zip: '',
  portalStatus: 'NONE',
  taxStatus: 'NOT SUBMITTED',
  taxIdMasked: '',
}

describe('matchesCustomerSearch', () => {
  it.each(['garcia', 'CÉSAR', 'cesar gar', 'cg diesel', 'cesar@example', '555-01', 'c10007'])(
    'finds the customer by %s',
    (search) => {
      expect(matchesCustomerSearch(cesar, search)).toBe(true)
    },
  )

  it('rejects text the customer does not contain and accepts an empty search', () => {
    expect(matchesCustomerSearch(cesar, 'ruiz')).toBe(false)
    expect(matchesCustomerSearch(cesar, '   ')).toBe(true)
  })
})
