export const INDIAN_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

export const PAN_ENTITY_TYPES: Record<string, string> = {
  P: 'Proprietorship / Individual',
  C: 'Company',
  F: 'Partnership / LLP',
  H: 'HUF',
  T: 'Trust',
  A: 'AOP',
  B: 'BOI',
  G: 'Government',
  J: 'Artificial Juridical Person',
  L: 'Local Authority',
};

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function validateGstinChecksum(gstin: string): boolean {
  const clean = (gstin || '').trim().toUpperCase();
  if (!GSTIN_REGEX.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const val = BASE36.indexOf(clean[i]);
    if (val === -1) return false;
    const factor = i % 2 === 0 ? 1 : 2;
    const prod = val * factor;
    sum += Math.floor(prod / 36) + (prod % 36);
  }
  const checkVal = (36 - (sum % 36)) % 36;
  return BASE36[checkVal] === clean[14];
}

export interface ParsedGstinInfo {
  gstin: string;
  validFormat: boolean;
  checksumValid: boolean;
  stateCode: string | null;
  state: string | null;
  pan: string | null;
  entityType: string | null;
}

export function parseGstinLocally(raw: string): ParsedGstinInfo {
  const gstin = (raw || '').trim().toUpperCase().replace(/\s+/g, '');
  const validFormat = GSTIN_REGEX.test(gstin);
  if (!validFormat) {
    return {
      gstin,
      validFormat: false,
      checksumValid: false,
      stateCode: null,
      state: null,
      pan: null,
      entityType: null,
    };
  }

  const stateCode = gstin.slice(0, 2);
  const state = INDIAN_STATE_CODES[stateCode] || null;
  const pan = gstin.slice(2, 12);
  const entityType = PAN_ENTITY_TYPES[pan[3]] || 'Other';
  const checksumValid = validateGstinChecksum(gstin);

  return {
    gstin,
    validFormat: true,
    checksumValid,
    stateCode,
    state,
    pan,
    entityType,
  };
}
