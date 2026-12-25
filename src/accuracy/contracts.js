// Ten made-up contracts with known answers: five jobs, five rentals. Some are
// awkward on purpose: split clauses, numbers in words, probation, yearly pay,
// and two that charge little or nothing, to catch invented costs.
// `quotes` only prove each answer is really in the text. They are not scored.
// `check` is one worked total: { month, noticeServed, monthly?, total }.

export const CONTRACTS = [
  {
    id: 'job-1 plain fixed bond',
    text: `OFFER LETTER
You will join Tarang Softworks as a Trainee Developer.
1. Your monthly salary will be Rs 30,000.
2. You agree to remain employed with the Company for 18 months from the date of joining.
3. If you resign within 18 months of joining, you shall pay the Company a sum of Rs 1,50,000 as liquidated damages. This sum does not reduce with time.
4. After joining, either side may end this employment with 60 days' notice, or salary in place of any days not served.
5. You will be entitled to 12 casual leaves each year.`,
    monthly: 30000,
    terms: [
      { kind: 'bond_fixed', amount: 150000, untilMonth: 18, quotes: ['If you resign within 18 months of joining, you shall pay the Company a sum of Rs 1,50,000 as liquidated damages.'] },
      { kind: 'notice', days: 60, quotes: ["After joining, either side may end this employment with 60 days' notice, or salary in place of any days not served."] },
    ],
    check: { month: 6, noticeServed: 15, total: 195000 },
  },
  {
    id: 'job-2 words and split clauses',
    text: `EMPLOYMENT AGREEMENT
Clause 4. The Employee shall serve the Company for a minimum of two years ("Service Period") from the Start Date.
Clause 5. The Employee is paid a gross salary of Rupees Forty Five Thousand every month.
Clause 9. The notice period applicable to the Employee is three months.
Clause 10. Salary shall be recovered for every day of notice that is not served.
Clause 14. Should the Employee leave during the Service Period, the Employee shall pay the Company Rupees Three Lakh, reducing in equal parts for each month served.
Clause 15. The Employee shall return the laptop and identity card on the last working day.`,
    monthly: 45000,
    terms: [
      { kind: 'bond_reducing', amount: 300000, untilMonth: 24, quotes: ['The Employee shall serve the Company for a minimum of two years', 'Should the Employee leave during the Service Period, the Employee shall pay the Company Rupees Three Lakh, reducing in equal parts for each month served.'] },
      { kind: 'notice', days: 90, quotes: ['The notice period applicable to the Employee is three months.'] },
    ],
    check: { month: 8, noticeServed: 90, total: 200000 },
  },
  {
    id: 'job-3 probation and yearly pay',
    text: `APPOINTMENT LETTER
Your annual cost to company is Rs 6,00,000.
Probation: The first 6 months of your employment are a probation period. During these 6 months, the notice period is 15 days.
Confirmation: After completing 6 months, the notice period will be 60 days.
Any shortfall in notice will be recovered at your gross monthly salary, worked out for the days not served.
Relocation: The Company will pay you relocation assistance of Rs 40,000. This is recoverable in full if you leave within one year of joining.
You must not work for another employer while employed with us.`,
    monthly: null,
    terms: [
      { kind: 'notice', days: 15, untilMonth: 6, quotes: ['The first 6 months of your employment are a probation period. During these 6 months, the notice period is 15 days.'] },
      { kind: 'notice', days: 60, fromMonth: 6, quotes: ['After completing 6 months, the notice period will be 60 days.'] },
      { kind: 'joining_bonus', amount: 40000, untilMonth: 12, quotes: ['The Company will pay you relocation assistance of Rs 40,000. This is recoverable in full if you leave within one year of joining.'] },
    ],
    check: { month: 7, noticeServed: 0, monthly: 45000, total: 130000 },
  },
  {
    id: 'job-4 no exit cost',
    text: `INTERNSHIP LETTER
We are glad to offer you a six-month internship with Kadamba Design Studio.
You will receive a stipend of Rs 15,000 per month.
You may end this internship at any time by informing your manager in writing. No notice period applies and no amount is payable by you.
The Studio will give you a certificate if you complete the full six months.
You will be reimbursed up to Rs 2,000 a month for travel.
A performance award of Rs 10,000 may be paid at the end of the internship.`,
    monthly: 15000,
    terms: [],
    check: { month: 2, noticeServed: 0, total: 0 },
  },
  {
    id: 'job-5 months of pay',
    text: `SERVICE AGREEMENT
1. The Employee's fixed pay is Rs 25,000 per month.
2. The Employee will attend a certification course paid for by the Company. The cost of the course is Rs 80,000.
3. If the Employee leaves within 15 months of joining, the Employee must repay the full cost of the course.
4. If the Employee leaves within 12 months of joining, the Employee must also pay the Company two months' salary as compensation.
5. The Employee must give 30 days' notice. Salary for any part of the 30 days not worked will be deducted.
6. Overtime is paid at Rs 200 per hour.`,
    monthly: 25000,
    terms: [
      { kind: 'bond_fixed', amount: 80000, untilMonth: 15, quotes: ['The cost of the course is Rs 80,000.', 'If the Employee leaves within 15 months of joining, the Employee must repay the full cost of the course.'] },
      { kind: 'bond_fixed', monthsOfPay: 2, untilMonth: 12, quotes: ["If the Employee leaves within 12 months of joining, the Employee must also pay the Company two months' salary as compensation."] },
      { kind: 'notice', days: 30, quotes: ["The Employee must give 30 days' notice."] },
    ],
    check: { month: 10, noticeServed: 0, total: 155000 },
  },
  {
    id: 'rental-1 plain lock-in',
    text: `RENT AGREEMENT
1. The Tenant shall pay a monthly rent of Rs 18,000 on or before the 5th.
2. The Tenant has paid a refundable deposit of Rs 54,000.
3. There is a lock-in period of 6 months. If the Tenant leaves before 6 months are complete, the Tenant shall pay rent for the balance of the lock-in period.
4. The Tenant shall give one month's notice before vacating, or pay rent for the days by which the notice falls short.
5. The Tenant shall not sublet the premises.`,
    monthly: 18000,
    terms: [
      { kind: 'lock_in', untilMonth: 6, quotes: ['If the Tenant leaves before 6 months are complete, the Tenant shall pay rent for the balance of the lock-in period.'] },
      { kind: 'notice', days: 30, quotes: ["The Tenant shall give one month's notice before vacating, or pay rent for the days by which the notice falls short."] },
    ],
    check: { month: 4, noticeServed: 10, total: 48000 },
  },
  {
    id: 'rental-2 painting as rent',
    text: `LEAVE AND LICENCE AGREEMENT
The Licensee shall pay a licence fee of Rs 22,000 per month.
The term is 11 months. Either party may end it by giving 30 days' notice in writing. The Licensee shall pay the licence fee for any part of the notice period not given.
On vacating, half a month's licence fee shall be deducted from the deposit towards painting.
A sum of Rs 2,500 shall also be deducted on vacating for deep cleaning.
The Licensee shall pay electricity and water bills as per actual use.
The deposit of Rs 66,000 will be returned within 15 days of vacating, after the deductions above.`,
    monthly: 22000,
    terms: [
      { kind: 'notice', days: 30, quotes: ["Either party may end it by giving 30 days' notice in writing."] },
      { kind: 'fixed_deduction', monthsOfPay: 0.5, quotes: ["On vacating, half a month's licence fee shall be deducted from the deposit towards painting."] },
      { kind: 'fixed_deduction', amount: 2500, quotes: ['A sum of Rs 2,500 shall also be deducted on vacating for deep cleaning.'] },
    ],
    check: { month: 5, noticeServed: 30, total: 13500 },
  },
  {
    id: 'rental-3 deposit lost early',
    text: `PG HOUSE TERMS
Monthly charges are Rs 9,500 including food.
Security deposit: Rs 10,000.
If a resident leaves within 3 months of moving in, the security deposit of Rs 10,000 will not be returned.
Residents who stay longer must give 15 days' notice after the first 3 months. Charges apply for each day of notice not given.
Late payment attracts a fine of Rs 100 per day.
A one-time admission fee of Rs 1,000 was collected at joining and is not refundable.`,
    monthly: 9500,
    terms: [
      { kind: 'bond_fixed', amount: 10000, untilMonth: 3, quotes: ['If a resident leaves within 3 months of moving in, the security deposit of Rs 10,000 will not be returned.'] },
      { kind: 'notice', days: 15, fromMonth: 3, quotes: ["Residents who stay longer must give 15 days' notice after the first 3 months."] },
    ],
    check: { month: 4, noticeServed: 0, total: 4750 },
  },
  {
    id: 'rental-4 flat exit charge',
    text: `CO-LIVING MEMBERSHIP
Your membership fee is Rs 14,000 per month for a shared room.
Your minimum stay is nine months. Leaving before nine months are complete attracts an early exit charge equal to one month's fee.
You received a festive discount of Rs 7,000 on joining. The discount of Rs 7,000 is reversed if you leave within 180 days.
An exit cleaning charge of Rs 1,500 applies to every member at move-out.
Guests may stay for up to 2 nights at Rs 500 a night.`,
    monthly: 14000,
    terms: [
      { kind: 'bond_fixed', monthsOfPay: 1, untilMonth: 9, quotes: ["Leaving before nine months are complete attracts an early exit charge equal to one month's fee."] },
      { kind: 'joining_bonus', amount: 7000, untilMonth: 6, quotes: ['The discount of Rs 7,000 is reversed if you leave within 180 days.'] },
      { kind: 'fixed_deduction', amount: 1500, quotes: ['An exit cleaning charge of Rs 1,500 applies to every member at move-out.'] },
    ],
    check: { month: 5, noticeServed: 0, total: 22500 },
  },
  {
    id: 'rental-5 notice only',
    text: `RENTAL AGREEMENT
The rent for the flat is Rs 26,500 a month and will rise by 5 percent after 11 months.
The Tenant may leave at any time. There is no lock-in period.
The Tenant must give 45 days' written notice. If less notice is given, rent for the missing days is payable.
The deposit of Rs 79,500 is fully refundable when the keys are returned.
The Owner will arrange painting at the Owner's own cost.
Society maintenance of Rs 2,200 a month is paid by the Owner.`,
    monthly: 26500,
    terms: [
      { kind: 'notice', days: 45, quotes: ["The Tenant must give 45 days' written notice. If less notice is given, rent for the missing days is payable."] },
    ],
    check: { month: 3, noticeServed: 15, total: 26500 },
  },
];
