import { makeTimestampTrigger } from '@/services/alarmTrigger';

const mod = (alarm: number | undefined) => ({
  default: { getNotificationSettings: async () => ({ android: { alarm } }) },
  AndroidNotificationSetting: { NOT_SUPPORTED: -1, DISABLED: 0, ENABLED: 1 },
  TriggerType: { TIMESTAMP: 0 },
}) as never;

describe('makeTimestampTrigger', () => {
  it('zgoda → dokładny (AlarmManager)', async () => {
    expect((await makeTimestampTrigger(mod(1)))(5)).toEqual({ type: 0, timestamp: 5, alarmManager: { allowWhileIdle: true } });
  });
  it('bez zgody → zwykły, ale zaplanowany', async () => {
    expect((await makeTimestampTrigger(mod(0)))(5)).toEqual({ type: 0, timestamp: 5 });
  });
  it('Android < 12 → dokładny', async () => {
    expect((await makeTimestampTrigger(mod(-1)))(5)).toHaveProperty('alarmManager');
  });
});
