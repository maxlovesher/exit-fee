// Two made-up contracts, each with saved terms so the demo works when the AI is
// busy or not set up. Every person and company here is invented. The saved terms
// were written by hand and still go through the same quote check as live ones.

const job = `NIMBUS LEDGER TECHNOLOGIES PVT LTD
OFFER OF EMPLOYMENT

Date: 4 January 2027
Candidate Name: Aarav Mehta
Email: aarav.mehta@example.com
Phone: +91 98765 43210
PAN: ABCDE1234F

Dear Aarav,

We are pleased to offer you the position of Associate Software Engineer at our Pune office.

1. Compensation
1.1 You will be paid a gross monthly salary of Rs 40,000, payable on the last working day of each month.
1.2 You will receive a one-time joining bonus of Rs 50,000 with your first salary.
1.3 If you leave the Company for any reason within 12 months of your joining date, the joining bonus is repayable in full.

2. Working hours and leave
2.1 Your working hours are 9:30 AM to 6:30 PM, Monday to Friday.
2.2 You are entitled to 18 days of paid leave in each calendar year.

3. Training and service commitment
3.1 The Company will provide a structured training programme during your first months of employment.
3.2 In consideration of this training, you agree to serve the Company for a minimum period of 24 months from your joining date.
3.3 If you resign before completing this period, you shall pay the Company Rs 2,00,000 towards training costs, reduced proportionately for each month of service completed.

4. Confidentiality
4.1 You will keep all Company information confidential during and after your employment.

5. Separation
5.1 Either party may end this employment by giving 90 days' written notice.
5.2 If you do not serve the full notice period, the Company will recover salary in lieu of the days not served.

6. General
6.1 This offer is governed by the laws of India and the courts at Pune have jurisdiction.

Accepted by: Aarav Mehta`;

const rental = `SUNDARI RESIDENCY PG
ACCOMMODATION AGREEMENT

This agreement is made on 1 July 2027 between Mrs. Kavita Rao, the Owner, and Ms. Diya Nair, the Resident.

Resident Phone: 91234 56780
Aadhaar: 1234 5678 9012

1. Room and rent
1.1 The Resident will occupy one bed in a twin-sharing room on the second floor.
1.2 The monthly rent is Rs 12,000, payable in advance by the 5th of each month.
1.3 The Resident has paid a refundable security deposit of Rs 24,000.
1.4 As a move-in offer, the Resident has received a discount of Rs 6,000 on the first month's rent. This discount must be returned if the Resident vacates within 6 months.

2. Meals and services
2.1 Breakfast and dinner are included. Lunch is not provided.
2.2 Electricity is charged separately according to the room meter.

3. Term
3.1 This agreement has a lock-in period of 11 months from the date of moving in.
3.2 If the Resident vacates during the lock-in period, rent for the remaining months of the lock-in period is payable to the Owner.

4. Leaving
4.1 The Resident must give 30 days' written notice before vacating.
4.2 Where notice is short, rent for the days not covered by notice will be charged.
4.3 A sum of Rs 4,000 will be deducted from the deposit for painting and cleaning when the Resident leaves.

5. House rules
5.1 Visitors are allowed in the common area until 9 PM.

Signed: Kavita Rao
Signed: Diya Nair`;

export const SAMPLES = [
  {
    id: 'job',
    title: 'Job offer with a bond',
    detail: 'Software job in Pune, two-year bond',
    text: job,
    startAt: 6,
    goal: { month: 12, budget: 100000, noticeServed: 30 },
    reply: `Hi Aarav,

Thanks for your message. We can do an 18-month bond and 60 days' notice.

Regards,
Priya Shah, HR`,
    saved: {
      contractType: 'job',
      monthly: {
        amount: 40000,
        quote: 'You will be paid a gross monthly salary of Rs 40,000, payable on the last working day of each month.',
      },
      terms: [
        {
          kind: 'bond_reducing',
          amount: 200000,
          untilMonth: 24,
          quotes: [
            'In consideration of this training, you agree to serve the Company for a minimum period of 24 months from your joining date.',
            'If you resign before completing this period, you shall pay the Company Rs 2,00,000 towards training costs, reduced proportionately for each month of service completed.',
          ],
        },
        {
          kind: 'notice',
          days: 90,
          quotes: [
            "Either party may end this employment by giving 90 days' written notice.",
            'If you do not serve the full notice period, the Company will recover salary in lieu of the days not served.',
          ],
        },
        {
          kind: 'joining_bonus',
          amount: 50000,
          untilMonth: 12,
          quotes: [
            'You will receive a one-time joining bonus of Rs 50,000 with your first salary.',
            'If you leave the Company for any reason within 12 months of your joining date, the joining bonus is repayable in full.',
          ],
        },
      ],
      questions: [],
    },
  },
  {
    id: 'rental',
    title: 'PG agreement with a lock-in',
    detail: 'Shared room, 11-month lock-in',
    text: rental,
    startAt: 4,
    goal: { month: 4, budget: 40000, noticeServed: 30 },
    reply: `Hello Diya,

I can bring the lock-in down to 7 months. Everything else stays as it is.

Thanks,
Kavita Rao`,
    saved: {
      contractType: 'rental',
      monthly: {
        amount: 12000,
        quote: 'The monthly rent is Rs 12,000, payable in advance by the 5th of each month.',
      },
      terms: [
        {
          kind: 'lock_in',
          untilMonth: 11,
          quotes: [
            'This agreement has a lock-in period of 11 months from the date of moving in.',
            'If the Resident vacates during the lock-in period, rent for the remaining months of the lock-in period is payable to the Owner.',
          ],
        },
        {
          kind: 'notice',
          days: 30,
          quotes: [
            "The Resident must give 30 days' written notice before vacating.",
            'Where notice is short, rent for the days not covered by notice will be charged.',
          ],
        },
        {
          kind: 'joining_bonus',
          amount: 6000,
          untilMonth: 6,
          quotes: [
            "As a move-in offer, the Resident has received a discount of Rs 6,000 on the first month's rent.",
            'This discount must be returned if the Resident vacates within 6 months.',
          ],
        },
        {
          kind: 'fixed_deduction',
          amount: 4000,
          quotes: ['A sum of Rs 4,000 will be deducted from the deposit for painting and cleaning when the Resident leaves.'],
        },
      ],
      questions: [],
    },
  },
];
