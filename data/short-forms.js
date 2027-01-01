// Everyday short forms of places. Countries are keyed by ISO code, US states by English name.
// '*' is accepted in every language; the others only in their own.
export const COUNTRY_SHORT = {
  '*': { US: ['USA'] },
  en: { AE: ['UAE', 'U.A.E.', 'Emirates'], SA: ['KSA'], KP: ['DPRK'], KR: ['ROK'], CN: ['PRC'], CD: ['DRC', 'DR Congo'], CF: ['CAR'], ZA: ['RSA', 'SA'], PG: ['PNG'], NZ: ['NZ'], FM: ['FSM'], GB: ['UK', 'GB'], BA: ['BiH'], US: ['US', 'USA'], DO: ['DR'], TT: ['T&T', 'TnT'], VC: ['SVG'], ST: ['STP'], SB: ['Solomons'] },
  es: { AE: ['EAU', 'Emiratos'], US: ['EEUU', 'EE. UU.', 'EUA'], DO: ['RD'], CD: ['RDC'], CF: ['RCA'], GB: ['RU'], NZ: ['NZ'], PG: ['PNG'] },
  fr: { AE: ['EAU'], CD: ['RDC'], CF: ['RCA'], GB: ['RU'], NZ: ['NZ'], US: ['USA'] },
  pt: { AE: ['EAU'], US: ['EUA'], CD: ['RDC'], CF: ['RCA'], GB: ['RU'], NZ: ['NZ'] },
  it: { AE: ['EAU'], US: ['USA'], CD: ['RDC'], GB: ['UK'], NZ: ['NZ'] },
  de: { AE: ['VAE'], US: ['USA'], GB: ['GB', 'UK'], NZ: ['NZ'] },
  nl: { AE: ['VAE'], US: ['VS'], GB: ['VK'], NZ: ['NZ'] },
  ru: { AE: ['ОАЭ'], US: ['США'], ZA: ['ЮАР'], CD: ['ДРК'], CF: ['ЦАР'], KP: ['КНДР'], CN: ['КНР'] },
  tr: { AE: ['BAE'], US: ['ABD'] },
};
export const STATE_SHORT = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' };
