import { autoPickCalendars } from '@/utils/deviceCalendarMap';

describe('kalendarze telefonu zaznaczane same przy pierwszej zgodzie', () => {
  it('wszystkie poza świętami i urodzinami', () => {
    const list = [
      { id: '1', title: 'Mój kalendarz', owner: 'ola@x.pl' },
      { id: '2', title: 'Rodzina', owner: 'family123@group.calendar.google.com' },
      { id: '3', title: 'Święta w Polsce', owner: 'pl.polish#holiday@group.v.calendar.google.com' },
      { id: '4', title: 'Urodziny', owner: 'addressbook#contacts@group.v.calendar.google.com' },
      { id: '5', title: 'Birthdays', owner: '' },
      { id: '6', title: 'Praca', owner: 'local' },
    ];
    expect(autoPickCalendars(list)).toEqual(['1', '2', '6']);
  });
});
