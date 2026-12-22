import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI ??= 'mongodb://localhost:27017/kilo-test';
process.env.SQUAD_DEFAULT_CODE ??= 'TEST';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { mentionsMealSlot } = require('./aiTasks') as typeof import('./aiTasks');

test('meal slot is trusted only when the text names one', () => {
  for (const t of ['2 roti for lunch', 'post workout shake', 'Post-workout whey', 'eggs at breakfast', 'evening snack: chana', 'dinner was rajma'])
    assert.equal(mentionsMealSlot(t), true, t);
  for (const t of ['2 roti and 1 katori rajma', 'log 4 eggs', 'banana', undefined])
    assert.equal(mentionsMealSlot(t), false, String(t));
});

test('meal titles may only name foods that are in the meal', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mealTitle } = require('./planner') as typeof import('./planner');
  assert.equal(mealTitle('Whey Isolate & Rice Puffs', [['whey_isolate', 25], ['dates', 25]]), 'Whey protein isolate + Dates');
  assert.equal(mealTitle('Chana & Curd', [['kala_chana', 125], ['curd', 125]]), 'Chana & Curd');
  assert.equal(mealTitle('Mess Thali with Omelette & Roti', [['mess_veg_thali', 485], ['omelette', 150], ['roti', 65]]), 'Mess Thali with Omelette & Roti');
});
