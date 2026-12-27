export type SystemAccessStatus = 'hosted access only' | 'not yet assessed';

export interface NecSystemEntry {
  system_id: string;
  name: string;
  status: SystemAccessStatus;
  sample_data: true;
}

/**
 * Sample-marked Phase 1 pilot registry covering NEC-01 through NEC-15.
 * Only NEC-01, NEC-03, and NEC-07 are in pilot scope as hosted-access-only;
 * all other entries remain not yet assessed.
 */
export const NEC_SYSTEMS_REGISTRY: readonly NecSystemEntry[] = [
  {
    system_id: 'NEC-01',
    name: 'NEC Mobile App (sample)',
    status: 'hosted access only',
    sample_data: true,
  },
  {
    system_id: 'NEC-02',
    name: 'NEC-02 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-03',
    name: 'NEC Admin Portal (sample)',
    status: 'hosted access only',
    sample_data: true,
  },
  {
    system_id: 'NEC-04',
    name: 'NEC-04 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-05',
    name: 'NEC-05 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-06',
    name: 'NEC-06 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-07',
    name: 'NEC Digital Wallet (sample)',
    status: 'hosted access only',
    sample_data: true,
  },
  {
    system_id: 'NEC-08',
    name: 'NEC-08 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-09',
    name: 'NEC-09 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-10',
    name: 'NEC-10 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-11',
    name: 'NEC-11 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-12',
    name: 'NEC-12 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-13',
    name: 'NEC-13 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-14',
    name: 'NEC-14 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
  {
    system_id: 'NEC-15',
    name: 'NEC-15 (sample placeholder)',
    status: 'not yet assessed',
    sample_data: true,
  },
] as const;
