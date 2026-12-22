// Everything a clinic would want to change lives in this file.
// The name, address, phone, hours and fees below are samples.
export const clinic = {
  name: 'Daant',
  kind: 'dental clinic',
  area: 'Bandra West, Mumbai',
  address: ['2nd floor, Sample House', 'Hill Road, Bandra West', 'Mumbai 400050'],
  phone: '+91 22 5550 0132',
  whatsapp: '', // digits only with country code, for example 919800000000. Empty lets the visitor pick the chat.
  email: 'hello@daant.example',
  hours: [
    ['Monday to Friday', '10 am to 8 pm'],
    ['Saturday', '10 am to 4 pm'],
    ['Sunday', 'Emergencies only'],
  ],
  slots: { weekday: ['10:00 am', '11:30 am', '2:00 pm', '4:30 pm', '6:30 pm'], saturday: ['10:00 am', '11:30 am', '1:00 pm', '3:00 pm'] },
}

export const fees = [
  ['Check-up with X-rays', '30 min', 700],
  ['Scale and polish', '40 min', 1800],
  ['Fluoride and sealant', '20 min', 1200],
  ['Tooth-coloured filling', '40 min', 2000],
  ['Root canal with crown', '3 visits', 22000],
  ['Whitening', '60 min', 12000],
  ['Implant with crown', '3 to 6 months', 48000],
  ['Clear aligners', '6 to 18 months', 95000],
]

export const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN')
