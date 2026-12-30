import { CAMPS } from './place';
import type { Chapter, Item, Shot } from './world';

const S = Math.PI, N = 0;
const shots = {
  gate: { from: [9, 4.4, 76], to: [0, 5, 42], drift: [-5, 0.5, -3] }, street: { from: [-3, 7, 34], to: [0, 3, -20], drift: [0, 1, -9] }, palace: { from: [13, 4, -36], to: [-2, 6, -58], drift: [-7, 0.6, 0] },
  altar: { from: [3.2, 2, -45.2], to: [0, 1.3, -50.6], drift: [-2.4, 0, -0.4] }, above: { from: [58, 50, 72], to: [-4, 0, -34], drift: [-18, -3, -8] }, road: { from: [4, 2.2, 104], to: [0, 3, 44], drift: [-3, 0.6, -10] },
  hall: { from: [503.4, 2.3, 5.6], to: [499, 1.2, -2], drift: [-1.6, 0, -0.6] }, chair: { from: [501.6, 1.6, 3.2], to: [500, 1, 5.4], drift: [-0.9, 0, 0] }, forest: { from: [-9, 3, 90], to: [-19, 1, 81], drift: [4, 0.4, 3] }, market: { from: [8, 2.4, 1], to: [18, 1.2, 9], drift: [2, 0.2, 2] },
  river: { from: [5, 6.5, 37], to: [-3, 1.5, 4], drift: [-4, -1.5, -6] }, launch: { from: [6, 2.6, 26], to: [-11, 1.2, 47], drift: [-1.5, 0.4, 1.5] },
} satisfies Record<string, Shot>;

const raise: Item['done'] = (w) => { w.flags.works++; };

/**
 * The story, from Knowledge_base/README.md. Dialogue is imagined; people, places and dates come from the notes.
 * Each chapter is a list of beats the simulation plays in order.
 */
export const CHAPTERS: Chapter[] = [
  {
    id: 'return', title: 'The Return', years: 'About 1440', summary: 'Prince Ogun comes home from exile to a city that wants him dead.',
    hero: { name: 'Prince Ogun', look: 'prince' }, sky: 'dusk', start: [0, 74, N], arms: ['ada'], flags: { works: 0 },
    cast: [{ tag: 'emotan', look: 'emotan', name: 'Emotan', at: [14.5, 8.6], yaw: Math.PI / 2 }, { tag: 'trader', look: 'chief', name: 'A trader', at: [-13, 7.6], yaw: -1.2 }],
    beats: [
      { type: 'tell', shot: shots.gate, text: ['Benin, about 1440.', 'Prince Ogun has lived for years in exile. His brother Uwaifiokun holds the throne.', 'Tonight the prince walks home alone.'] },
      { type: 'go', to: [0, 33], task: 'Cross the causeway and enter the city' },
      { type: 'say', lines: [['ogun', 'The walls are low. The moat is half full of earth. This is what my brother has kept.']] },
      { type: 'talk', who: 'emotan', task: 'Find Emotan in the market', lines: [
        ['emotan', 'Prince Ogun. I would know that walk anywhere. Come away from the lamp.'], ['ogun', 'You are Emotan. You trade here.'], ['emotan', 'I trade, and I listen. Your brother knows you are in the city. His men will come for you tonight.'],
        ['ogun', 'You risk your life by telling me.'], ['emotan', 'A city is more than the man who sits in its palace. Go behind my stall, to the house with the open door. I will watch the road.']] },
      { type: 'go', to: [32.4, 13.8], r: 2.6, task: 'Hide beside Emotan’s house' },
      { type: 'say', lines: [['emotan', 'They are here. Three of them, with blades drawn.'], ['ogun', 'Then I am done with hiding.']], before: (w) => { w.place('emotan', 29, 9.6, 2.6); } },
      { type: 'fight', task: 'Defeat Uwaifiokun’s men', waves: [[{ kind: 'rival', at: [22, 8.6], n: 3 }]] },
      { type: 'go', to: [0, -24], r: 4, task: 'Go to the palace gate' },
      { type: 'say', lines: [['uwaifiokun', 'You should have stayed in the forest, brother.'], ['ogun', 'You sent men to kill me in the dark. Come and finish it in the open.']] },
      { type: 'fight', task: 'Defeat Uwaifiokun', waves: [[{ kind: 'rival', at: [0, -36], n: 3 }], [{ kind: 'champion', at: [0, -42], name: 'Uwaifiokun' }, { kind: 'rival', at: [6, -44] }]] },
      { type: 'tell', shot: shots.above, sky: 'day', text: ['The prince takes the throne, and a new name: Ewuare.', 'He begins with the city itself.'], before: (w) => { w.hero.look = 'oba-war'; w.hero.name = 'Oba Ewuare'; w.place('emotan', 4, 28, 1.6); w.move(0, 30, S); } },
      { type: 'find', task: 'Order the rebuilding of Benin City', items: [
        { id: 'wall', at: [-11, 37], look: 'stake', label: 'Raise the walls', say: [['ewuare', 'Higher. Twice the height of two men, and higher still.']], done: raise },
        { id: 'moat', at: [3, 62.4], look: 'stake', label: 'Deepen the moat', say: [['ewuare', 'Dig until the earth from the ditch becomes the wall. Let one work build the other.']], done: raise },
        { id: 'street', at: [0, 8], look: 'stake', label: 'Lay out straight streets', say: [['ewuare', 'A straight road, from the gate to the palace. A stranger should see at once that this place was planned.']], done: raise },
        { id: 'lamp', at: [5.6, -11.4], look: 'stake', label: 'Set the street lamps', say: [['ewuare', 'Fill them with palm oil. My city will not be dark again.']], done: raise }] },
      { type: 'find', task: 'Go to the palace altar', items: [{ id: 'head', at: [0, -47.4], look: 'bronze', label: 'Place the first bronze head', done: (w) => { w.flags.heads = 1; } }] },
      { type: 'say', lines: [['ewuare', 'A head in bronze for every Oba who has gone. We will not forget who held this place before us.']] },
      { type: 'tell', shot: shots.altar, text: ['Under Ewuare, Benin grows from a city into an empire.', 'Tradition says Emotan was honoured for what she did that night.'] },
    ],
    notes: ['Ewuare is remembered for rebuilding and fortifying Benin City, and for making the title of Oba hereditary.', 'The conversations in this game are imagined.'],
  },
  {
    id: 'conqueror', title: 'The Conqueror', years: 'Late 15th century', summary: 'Oba Ozolua marches out to break three war camps, and meets a stranger at the gate.',
    hero: { name: 'Oba Ozolua', look: 'oba-war' }, sky: 'day', start: [0, -36, S], arms: ['ada', 'assault'], flags: { works: 4, heads: 1, camps: 3 },
    cast: [{ tag: 'ezomo', look: 'warrior', name: 'The Ezomo', at: [2.4, -33], yaw: 1.2, weapon: 'ada' }],
    beats: [
      { type: 'tell', shot: shots.palace, text: ['Late in the 15th century, Oba Ozolua rules Benin.', 'He is credited with hundreds of battles. People call him the Conqueror.'] },
      { type: 'talk', who: 'ezomo', task: 'Speak with the Ezomo', lines: [['ezomo', 'My Oba. Three war camps have closed the southern road. No trader has come through in a month.'], ['ozolua', 'Three camps, and they face the road?'], ['ezomo', 'They expect you to send me.'], ['ozolua', 'Then they expect the wrong man. Bring four warriors and follow.']] },
      { type: 'do', run: (w) => { w.remove('ezomo'); w.allies(4, 0, -30); } },
      { type: 'go', to: [0, 66], r: 4, task: 'Lead your warriors out of the south gate' },
      { type: 'fight', task: 'Break the western camp', waves: [[{ kind: 'rival', at: CAMPS[0], n: 4 }], [{ kind: 'rival', at: [-24, 88], n: 2 }]] },
      { type: 'find', task: 'Pull down the camp’s standard', items: [{ id: 's0', at: [CAMPS[0][0], CAMPS[0][1] + 1.5], look: 'standard', label: 'Pull down the standard', done: (w) => { w.flags.camps = 2; } }] },
      { type: 'fight', task: 'Break the eastern camp', waves: [[{ kind: 'rival', at: CAMPS[1], n: 5 }], [{ kind: 'rival', at: [28, 100], n: 3 }]] },
      { type: 'find', task: 'Pull down the camp’s standard', items: [{ id: 's1', at: [CAMPS[1][0], CAMPS[1][1] + 1.5], look: 'standard', label: 'Pull down the standard', done: (w) => { w.flags.camps = 1; } }] },
      { type: 'fight', task: 'Defeat the war captain', waves: [[{ kind: 'rival', at: [0, 108], n: 4 }], [{ kind: 'champion', at: CAMPS[2], name: 'The war captain' }, { kind: 'rival', at: [5, 118], n: 2 }]] },
      { type: 'find', task: 'Pull down the last standard', items: [{ id: 's2', at: [CAMPS[2][0], CAMPS[2][1] + 1.5], look: 'standard', label: 'Pull down the standard', done: (w) => { w.flags.camps = 0; } }] },
      { type: 'say', lines: [['ozolua', 'The road is open. Let it be known who opened it.'], ['warrior', 'My Oba, there are strangers at the gate. They came by river, and they ask for you.']], before: (w) => { const a = w.add('npc', 'sailor', 2.2, 64, 'none'); a.tag = 'aveiro'; a.name = 'Aveiro'; } },
      { type: 'talk', who: 'aveiro', task: 'Return to the gate and meet the strangers', lines: [['aveiro', 'Great king, I am João Afonso de Aveiro. I serve the King of Portugal.'], ['ozolua', 'You have come a long way. What do you carry?'], ['aveiro', 'Brass, coral and fine cloth. We hope to buy pepper and ivory.'], ['ozolua', 'You may trade at the port of Ughoton. You will pay the toll there, as everyone does.'], ['aveiro', 'And the road inland?'], ['ozolua', 'The road inland is mine.']] },
      { type: 'tell', shot: shots.gate, text: ['In 1487 a Portuguese trading post stands at Ughoton.', 'Benin’s guilds cast imported brass into works that will become famous. Trade comes on Benin’s terms.'] },
    ],
    notes: ['The three camps are invented for this game. They stand in for the many campaigns credited to Ozolua.', 'Portuguese contact is dated to about 1485.'],
  },
  {
    id: 'mother', title: 'Mother and Son', years: 'Early 16th century', summary: 'An Igala army is coming. Oba Esigie turns to his mother, Idia.',
    hero: { name: 'Oba Esigie', look: 'oba-war' }, sky: 'gold', start: [0, -34, N], arms: ['ada', 'assault'], flags: { works: 4, heads: 2 },
    cast: [{ tag: 'idia', look: 'idia', name: 'Queen Idia', at: [-1.6, -46.4], yaw: S }, { tag: 'guard1', look: 'warrior', name: 'A palace guard', at: [-6, -46], yaw: S, weapon: 'ada' }, { tag: 'guard2', look: 'warrior', name: 'A palace guard', at: [6, -46], yaw: S, weapon: 'ada' }],
    beats: [
      { type: 'tell', shot: shots.palace, text: ['Early in the 16th century. A war between brothers has ended, and Esigie is Oba.', 'Now an Igala army marches on Benin City.'] },
      { type: 'talk', who: 'idia', task: 'Find Queen Idia at the altar', lines: [['idia', 'You have not slept, my son.'], ['esigie', 'They are a day away. Some of the chiefs say we should wait behind the walls.'], ['idia', 'And what do you say?'], ['esigie', 'That a kingdom that hides is already half taken.'], ['idia', 'Good. Then we prepare. Bring me three things, and I will bring you an army.']] },
      { type: 'find', task: 'Bring Idia what she asked for', items: [
        { id: 'coral', at: [-14.5, -40], look: 'coral', label: 'Take the coral beads', say: [['esigie', 'Coral, for rank and for power.']] },
        { id: 'gourd', at: [17, 8.6], look: 'gourd', label: 'Take the medicine gourd', say: [['warrior', 'The healers prepared it last night. They said she would send for it.']] },
        { id: 'horn', at: [-8.6, 34.5], look: 'horn', label: 'Take the war horn', say: [['esigie', 'My father’s war horn. It has been quiet too long.']], done: (w) => { w.gear.horn = true; } }] },
      { type: 'say', lines: [['idia', 'I will stand at the gate with you. When you see their front line, sound the horn.']], before: (w) => { w.place('idia', -3.6, 27, S); w.remove('guard1'); w.remove('guard2'); } },
      { type: 'go', to: [0, 30], r: 4, task: 'Take your place at the south gate' },
      { type: 'horn', task: 'Sound the war horn (H)' },
      { type: 'fight', task: 'Throw back the Igala vanguard', waves: [[{ kind: 'rival', at: [0, 62], n: 5 }], [{ kind: 'rival', at: [0, 66], n: 4 }]] },
      { type: 'say', lines: [['idia', 'That was only the front of them. Hold the causeway. They can only cross it a few at a time.'], ['esigie', 'Then the moat will fight for us.']] },
      { type: 'fight', task: 'Defeat the Igala commander', waves: [[{ kind: 'rival', at: [0, 64], n: 5 }], [{ kind: 'champion', at: [0, 70], name: 'The Igala commander' }, { kind: 'rival', at: [0, 74], n: 3 }]] },
      { type: 'go', to: [0, -45], r: 3.5, task: 'Return to the palace', before: (w) => { w.place('idia', 1.2, -48, S); } },
      { type: 'say', lines: [['esigie', 'Everyone here saw who won this war. There has never been a title for what you are. There is one now.'], ['esigie', 'Iyoba. Mother of the Oba.'], ['idia', 'And what does an iyoba do?'], ['esigie', 'She has her own palace. And when she speaks, the Oba listens.'], ['idia', 'Then nothing has changed, except the palace.']] },
      { type: 'tell', shot: shots.altar, text: ['Idia becomes the first iyoba, with a palace of her own.', 'Her face, carved in ivory, is still known across the world.'] },
    ],
    notes: ['Idia is said to have led her own army and was believed to hold mystical powers.', 'The errands and speeches here are imagined.'],
  },
  {
    id: 'conference', title: 'The Conference', years: 'Berlin, 1884-1885', summary: 'European powers meet to discuss Africa. No African ruler is in the room.',
    hero: { name: 'A witness', look: 'none' }, sky: 'lamplight', start: [503, 4.6, 0.7], arms: ['none'], room: true, ghost: true,
    cast: ([['elder', 497.3, -3], ['envoy', 497.3, -0.4], ['grey', 497.3, 2.2], ['soldierA', 502.7, -3.2], ['elder', 502.7, -0.6], ['grey', 502.7, 2], ['envoy', 499.2, -5.5]] as const).map(([look, x, z], i) => ({ tag: `d${i}`, look: `delegate-${look}`, name: 'A delegate', at: [x, z] as [number, number], yaw: x < 499 ? -Math.PI / 2 : x > 501 ? Math.PI / 2 : S })),
    beats: [
      { type: 'tell', shot: shots.hall, text: ['Almost four hundred years later. Berlin, the winter of 1884.', 'European powers have come to agree on rules for claiming land in Africa.', 'You are not on the list of guests. Walk through the room and listen.'] },
      { type: 'find', task: 'Look around the conference room', items: [
        { id: 'map', at: [500, -5.1], look: 'spark', label: 'Look at the map', say: [['delegate', 'The coast is known well enough. The interior we can settle on paper.'], ['chair', 'Paper is what we are here for, gentlemen.']] },
        { id: 'talkers', at: [497.2, 0.8], look: 'spark', label: 'Listen to the delegates', say: [['delegate', 'A claim must be more than a flag on a beach. There must be treaties, and men to hold the ground.'], ['delegate', 'Then we shall need a great many treaties.']] },
        { id: 'paper', at: [502.5, 0.7], look: 'spark', label: 'Read the agreement', say: [['chair', 'Free trade on the rivers. Notice to be given of new claims. Are we agreed?'], ['delegate', 'Agreed.']] },
        { id: 'chair', at: [500, 5.6], look: 'spark', label: 'Look at the empty chair', say: [['delegate', 'Is someone still expected?'], ['chair', 'No. No one.']] }] },
      { type: 'tell', shot: shots.chair, text: ['No African ruler was in the room.', 'In Benin City, no one had been told that the meeting took place.'] },
    ],
    notes: ['Many in Benin see the conference as the origin of the British conquest, and this story follows that view.', 'Most historians say it set rules for European claims and did not hand Benin to Britain directly. The invasion came about 12 years later.', 'The empty chair is a symbol made for this game.'],
  },
  {
    id: 'refusal', title: 'The Refusal', years: '1892-1896', summary: 'A British officer brings a treaty to Oba Ovonramwen. Asoro stands beside the throne.',
    hero: { name: 'Asoro', look: 'asoro' }, sky: 'day', start: [0, 22, S], arms: ['eben'], flags: { works: 4, heads: 5 },
    cast: [{ tag: 'gallwey', look: 'envoy', name: 'Gallwey', at: [0, 35], yaw: N }, { tag: 'sol1', look: 'soldierA', name: 'A soldier', at: [-2, 37], yaw: N, weapon: 'rifle' }, { tag: 'sol2', look: 'soldierB', name: 'A soldier', at: [2, 37], yaw: N, weapon: 'rifle' }, { tag: 'oba', look: 'oba', name: 'Oba Ovonramwen', at: [0, -48.6], yaw: S }, { tag: 'ologbosere', look: 'ologbosere', name: 'Ologbosere', at: [-3.6, -46.6], yaw: S - 0.4, weapon: 'ada' }, { tag: 'g1', look: 'warrior', name: 'A palace guard', at: [5.4, -46.6], yaw: S + 0.4, weapon: 'ada' }],
    beats: [
      { type: 'tell', shot: shots.street, text: ['Benin City, 1892. Oba Ovonramwen rules, and Asoro serves him as a war leader.', 'Asoro carries the eben, the blade of ceremony. A visitor has asked to be received.'] },
      { type: 'talk', who: 'gallwey', task: 'Meet the visitor at the gate', lines: [['gallwey', 'Captain Gallwey, for Her Majesty’s government. I have a treaty for your king.'], ['asoro', 'He is the Oba. Your soldiers stay at the gate.'], ['gallwey', 'That was not what I was promised.'], ['asoro', 'It is what is being offered. Walk with me.']] },
      { type: 'do', run: (w) => { w.place('gallwey', 2.4, -41, N); } },
      { type: 'go', to: [0, -42], r: 3.4, task: 'Walk to the palace' },
      { type: 'say', lines: [['gallwey', 'Your Majesty, this paper offers the protection of the Queen, and friendship between our nations.'], ['ovonramwen', 'We have traded with your nation for more than three hundred years. What does the paper say about trade?'], ['gallwey', 'That it should be free, and open to our merchants. That disputes come to our consul.'], ['ovonramwen', 'So our tolls end, and your judge sits above me. Asoro, you have heard him. What would you say?']] },
      { type: 'choose', prompt: ['ovonramwen', 'Speak freely.'], options: [
        { text: 'A friend does not ask us to give up the road.', reply: [['asoro', 'A friend does not ask us to give up the road. Only someone who means to use it does.'], ['ovonramwen', 'That is how it sounds to me.']] },
        { text: 'Ask what happened to those who signed.', reply: [['asoro', 'Ask him what happened to our neighbours who signed.'], ['gallwey', 'They have peace.'], ['ovonramwen', 'They had peace before.']] },
        { text: 'The Oba needs no protection from his own gate.', reply: [['asoro', 'The Oba needs no protection inside his own walls.'], ['ovonramwen', 'And he will not pay for it with those walls.']] }] },
      { type: 'say', lines: [['ovonramwen', 'Captain, you will leave as you came, with your paper unsigned. Benin will trade as it always has. It will not be owned.'], ['gallwey', 'My government will be disappointed.'], ['ovonramwen', 'It has that right.']] },
      { type: 'tell', shot: shots.market, text: ['The pressure does not stop. Treaties are signed with Benin’s neighbours, one after another.', 'In 1896 the Oba halts the supply of palm produce.'], before: (w) => { for (const t of ['gallwey', 'sol1', 'sol2']) w.remove(t); w.place('ologbosere', 3, 30, N); w.move(0, 4, -Math.PI / 2); } },
      { type: 'find', task: 'Close the palm oil trade in the market', items: [
        { id: 'o1', at: [11, 7], look: 'jars', label: 'Seal the oil jars', say: [['asoro', 'By order of the Oba, no palm oil leaves the city.']] }, { id: 'o2', at: [23, 6.8], look: 'jars', label: 'Seal the oil jars' }, { id: 'o3', at: [-18, 7.4], look: 'jars', label: 'Seal the oil jars', say: [['asoro', 'Tell your buyers on the coast. The gate is closed until they come to us with respect.']] }] },
      { type: 'talk', who: 'ologbosere', task: 'Speak with Ologbosere near the south gate', lines: [['ologbosere', 'They will not take this quietly. I have seen the soldiers they keep on the coast.'], ['asoro', 'Then we should be ready before they are.'], ['ologbosere', 'Put the eben away, my friend. You will not need it for what comes next.']] },
      { type: 'find', task: 'Return the eben to the palace and take up the ada', items: [{ id: 'ada', at: [2.6, -48.4], look: 'ada', label: 'Lay down the eben and take the ada', done: (w) => { w.arms = ['ada']; w.hero.weapon = 'ada'; } }] },
      { type: 'tell', shot: shots.palace, sky: 'dusk', text: ['The refusal is Benin’s answer.', 'On the coast, others are already deciding what to do about it.'] },
    ],
    notes: ['In this story the Oba refuses the treaty outright. Historical accounts of 1892 are more complicated: Britain claimed that a treaty had been agreed, and what the Oba understood or accepted is disputed.', 'Benin did restrict and then halt palm produce in 1896.'],
  },
  {
    id: 'waterside', title: 'The Waterside', years: 'Late 1896', summary: 'At Gelegele, on the Benin River, Asoro guards the Oba’s order against raiders in canoes.',
    hero: { name: 'Asoro', look: 'asoro' }, sky: 'gold', start: [0, -52, S], river: true, arms: ['ada', 'rifle', 'assault'], flags: {},
    cast: [
      { tag: 'toll', look: 'marketer', name: 'The toll keeper', at: [2.8, -30], yaw: N }, { tag: 'headman', look: 'elderfolk', name: 'The river headman', at: [-3.4, 5.4], yaw: -0.8 },
      { tag: 'w1', look: 'porter', name: 'A porter', at: [6.2, 3.4], yaw: 2 }, { tag: 'w2', look: 'buyer', name: 'A cloth seller', at: [23, -1.4], yaw: S }, { tag: 'w3', look: 'folk', name: 'A fisherman', at: [-20.4, 7], yaw: 1 }, { tag: 'w4', look: 'smithy', name: 'A boat builder', at: [-12.2, 8.6], yaw: S }, { tag: 'w5', look: 'buyer', name: 'A trader', at: [13.4, -5.9], yaw: S }, { tag: 'w6', look: 'drummer', name: 'A drummer', at: [8.4, -9], yaw: 0.6 },
    ],
    beats: [
      { type: 'tell', shot: shots.river, text: ['Late 1896. The Oba has stopped the palm oil trade.', 'South-west of the city, the forest opens on the Benin River. This is the waterside at Gelegele.', 'Asoro has come to see that the order is kept.'] },
      { type: 'talk', who: 'toll', task: 'Speak with the toll keeper on the forest road', lines: [['toll', 'You are from the palace. Good. I have collected no toll for nine days, and I have never been so busy.'], ['asoro', 'Busy with what?'], ['toll', 'Turning people round. The buyers on the coast have doubled their price. They send strangers in canoes to fetch what our own people will not sell.'], ['asoro', 'Who speaks for the waterside?'], ['toll', 'The headman. Follow the road until your feet are wet.']] },
      { type: 'talk', who: 'headman', task: 'Find the headman beside the jetty', lines: [['headman', 'My father carried coral and brass up from this jetty, and pepper down to it. Every boat waited its turn.'], ['asoro', 'And now?'], ['headman', 'Now they come at dusk and wait for nobody. Three canoes, perhaps four. They want the oil that is still in the sheds.'], ['asoro', 'Then we will seal it before they come.']] },
      { type: 'find', task: 'Seal the oil at the waterside', items: [
        { id: 'r1', at: [8, 4.6], look: 'jars', label: 'Seal the casks', say: [['asoro', 'No oil leaves the river. That is the word of the Oba.']] }, { id: 'r2', at: [18.4, 5.4], look: 'jars', label: 'Seal the casks' }, { id: 'r3', at: [-9.4, 5], look: 'jars', label: 'Seal the oil jars', say: [['headman', 'Asoro! Paddles! Out past the stilt houses!']] }] },
      { type: 'fight', task: 'Drive the raiders off the beach', waves: [[{ kind: 'rival', at: [-15, 8.4], n: 4 }], [{ kind: 'rival', at: [13, 9.6], n: 4 }], [{ kind: 'rival', at: [-10, 9.6], n: 2 }, { kind: 'rival', at: [22, 9.6], n: 3 }]], before: (w) => { for (const t of ['w1', 'w2', 'w3', 'w4', 'w5', 'w6']) w.remove(t); w.place('headman', -16.4, -12.2, S); } },
      { type: 'say', lines: [['asoro', 'Their captain is still on the jetty. He thinks the water will protect him.']] },
      { type: 'fight', task: 'Defeat the raiders’ captain on the jetty', waves: [[{ kind: 'rival', at: [0, 20], n: 2 }, { kind: 'champion', at: [0, 27], name: 'The raiders’ captain' }]] },
      { type: 'find', task: 'Cut the raiders’ canoes loose', items: [{ id: 'c1', at: [1.8, 18], look: 'spark', label: 'Cut the rope' }, { id: 'c2', at: [-1.8, 23], look: 'spark', label: 'Cut the rope' }, { id: 'c3', at: [1.8, 27.5], look: 'spark', label: 'Cut the rope', say: [['asoro', 'Let the river take them home empty.']] }] },
      { type: 'tell', shot: shots.launch, sky: 'dusk', text: ['A steam launch from the coast is standing in midstream. It has watched the whole fight.', 'Nobody aboard waves.', 'By the time the lamps are lit it has gone, back towards the sea.'], before: (w) => { w.flags.launch = 1; w.place('headman', -1.2, 8.4, S); w.move(1.2, 12, S); } },
      { type: 'talk', who: 'headman', task: 'Speak with the headman', lines: [['headman', 'Those were not raiders on that boat.'], ['asoro', 'No. They were counting us.'], ['headman', 'What shall I tell the waterside?'], ['asoro', 'Mend the nets. Keep the canoes high on the bank. And if that launch comes back with others behind it, send your fastest runner to the city.']] },
    ],
    notes: ['Gelegele is a real riverside community south-west of Benin City. Ughoton, near it, was the kingdom’s old port for trade with Europeans.', 'The raiders, the headman and this fight are invented. Benin did halt palm produce in 1896.', 'The way the waterside looks here is imagined.'],
  },
  {
    id: 'invasion', title: 'The Invasion', years: 'February 1897', summary: 'Asoro holds the road to Benin City against two waves of British soldiers.',
    hero: { name: 'Asoro', look: 'asoro' }, sky: 'storm', start: [0, 16, S], arms: ['ada', 'rifle', 'assault'], gear: { horn: true }, flags: { works: 4, heads: 5, war: 1 },
    cast: [{ tag: 'ologbosere', look: 'ologbosere', name: 'Ologbosere', at: [1.8, 25], yaw: N, weapon: 'ada' }],
    beats: [
      { type: 'tell', shot: shots.road, text: ['January 1897. James Phillips leads a British party towards Benin City. It is attacked near Ugbine.', 'Benin sees an attempt to take the city. Britain sees a reason to invade.', 'In February, the soldiers come.'] },
      { type: 'talk', who: 'ologbosere', task: 'Speak with Ologbosere', lines: [['ologbosere', 'Our scouts count a small force on the south road. Dark coats, pale helmets, and a rifle for every man.'], ['asoro', 'Small?'], ['ologbosere', 'This one is small. The next will not be.'], ['asoro', 'Then we will break this one quickly. Where is the war mask?'], ['ologbosere', 'By the gate, where it has always been. Wear it, and your ada will strike like ten.']] },
      { type: 'find', task: 'Take the Warrior Kings mask by the south gate', items: [{ id: 'mask', at: [6.4, 35.6], look: 'mask-warrior', label: 'Put on the Warrior Kings mask', say: [['asoro', 'Lend me your strength, and hide me from their guns.']], done: (w) => { w.gear.mask = 'warrior'; } }] },
      { type: 'horn', task: 'Sound the war horn (H) to call your warriors' },
      { type: 'fight', task: 'Defeat the first wave', waves: [[{ kind: 'redcoat', at: [0, 80], n: 4 }], [{ kind: 'redcoat', at: [0, 86], n: 4 }]] },
      { type: 'say', lines: [['warrior', 'They are running! They are running back down the road!'], ['asoro', 'Let them run. Someone has to tell the others what is here.'], ['ologbosere', 'The others are already coming. They have cannon. Go to the palace, Asoro. The Queen’s mask is waiting for you.']] },
      { type: 'find', task: 'Take the Idia mask from the palace courtyard', items: [{ id: 'idia', at: [-7, -44], look: 'mask-idia', label: 'Put on the mask of Idia', say: [['asoro', 'Mother of the Oba. You held this city once. Hold it with me now.']], done: (w) => { w.gear.mask = 'idia'; } }] },
      { type: 'go', to: [0, 28], r: 4, task: 'Return to the south gate' },
      { type: 'fight', task: 'Hold the gate against the second wave', waves: [[{ kind: 'redcoat', at: [0, 72], n: 5 }, { kind: 'cannon', at: [-7.5, 72] }], [{ kind: 'redcoat', at: [0, 82], n: 5 }, { kind: 'cannon', at: [8, 74] }], [{ kind: 'redcoat', at: [0, 80], n: 5 }, { kind: 'officer', at: [0, 86], name: 'British officer' }]] },
      { type: 'say', lines: [['ologbosere', 'There are more. The whole road is full of them.'], ['asoro', 'Take your men north. Get the Oba away, and keep fighting.'], ['ologbosere', 'And you?'], ['asoro', 'No one but the Oba passes this road.']] },
      { type: 'hold', seconds: 45, crowd: 8, from: [[-4, 66], [4, 68], [0, 74]], task: 'Make your last stand', before: (w) => { w.remove('ologbosere'); } },
      { type: 'tell', shot: shots.gate, sky: 'fire', text: ['Asoro falls where he stood.', 'Legend says that bullets could not harm him as long as he never looked back.', 'A statue in Benin City is said to mark the place.', 'The city is taken, and it burns.'], before: (w) => { w.flags.fire = 1; w.hero.act = 'dead'; w.hero.t = 0; } },
    ],
    notes: ['The masks’ powers are inventions of this game. They are not claims about the real objects.', 'Asoro is remembered for declaring that no one but the Oba should pass the road.', 'Harry Rawson commanded the February 1897 expedition.'],
  },
  {
    id: 'taken', title: 'What Was Taken', years: '1897 and after', summary: 'Ologbosere saves what he can from the burning city, and fights on from the forest.',
    hero: { name: 'Ologbosere', look: 'ologbosere' }, sky: 'fire', start: [0, -20, N], arms: ['ada', 'rifle', 'assault'], gear: { horn: true }, flags: { works: 4, heads: 0, fire: 1 },
    cast: [{ tag: 'smith', look: 'chief', name: 'A bronze caster', at: [-4.4, -25.8], yaw: S }],
    beats: [
      { type: 'tell', shot: shots.above, text: ['Benin City is burning. Soldiers carry the kingdom’s bronzes out of the palace.', 'Ologbosere has come back for them.'] },
      { type: 'talk', who: 'smith', task: 'Speak with the bronze caster at the palace gate', lines: [['caster', 'You there! Who goes?'], ['ologbosere', 'A friend. You are from the casters’ guild.'], ['caster', 'My grandfather’s grandfather made some of the heads they are packing into crates. They call it paying for the war.'], ['ologbosere', 'Then we will take back what we can carry.']] },
      { type: 'fight', task: 'Drive the looters from the courtyard', waves: [[{ kind: 'redcoat', at: [0, -42], n: 4 }], [{ kind: 'redcoat', at: [-14, -40], n: 2 }, { kind: 'redcoat', at: [14, -40], n: 2 }]] },
      { type: 'find', task: 'Recover the stolen bronzes', items: [{ id: 'b1', at: [-10, -44], look: 'bronze', label: 'Recover a bronze head' }, { id: 'b2', at: [11, -41], look: 'bronze', label: 'Recover a bronze head' }, { id: 'b3', at: [2.4, -46.6], look: 'bronze', label: 'Recover a bronze head', say: [['ologbosere', 'Three. There were hundreds.']] }] },
      { type: 'go', to: [0, 30], r: 4, task: 'Escape through the south gate' },
      { type: 'fight', task: 'Cut your way through the gate', waves: [[{ kind: 'redcoat', at: [0, 52], n: 4 }, { kind: 'officer', at: [0, 62], name: 'British officer' }]] },
      { type: 'go', to: [-14, 78], r: 5, task: 'Reach the forest' },
      { type: 'tell', shot: shots.forest, sky: 'dusk', text: ['For two years Ologbosere fights from the forest.', 'Oba Ovonramwen is sent into exile in Calabar.'], before: (w) => { w.flags.camp = 1; w.move(-16, 82, N); w.allies(4, -18, 83); w.hero.hp = 100; } },
      { type: 'horn', task: 'Sound the horn (H) for an ambush' },
      { type: 'fight', task: 'Ambush the patrols', waves: [[{ kind: 'redcoat', at: [6, 92], n: 4 }], [{ kind: 'redcoat', at: [10, 74], n: 4 }], [{ kind: 'redcoat', at: [14, 96], n: 4 }, { kind: 'officer', at: [18, 92], name: 'The patrol commander' }]] },
      { type: 'say', lines: [['warrior', 'We won again. But there are fewer of us each time.'], ['ologbosere', 'Then let each of us be remembered by more people. That is how a kingdom outlives a war.']] },
      { type: 'tell', shot: shots.road, sky: 'dawn', text: ['In 1899 Ologbosere is betrayed, tried and executed.', 'Ovonramwen dies in exile in 1914. His son, Eweka II, rebuilds the palace.', 'Around 1933, Akenzua II begins the campaign to bring the Bronzes home.', '2022. Benin City.'], before: (w) => { w.actors = w.actors.filter((a) => a === w.hero); w.flags.fire = 0; w.flags.camp = 0; w.flags.home = 1; w.arms = ['none']; w.hero.weapon = 'none'; w.gear.horn = false; w.move(0, -36, N); const o = w.add('npc', 'oba', -2.6, -48.2, 'none'); o.tag = 'oba'; o.name = 'The Oba'; o.yaw = S - 0.5; const c = w.add('npc', 'emotan', 3.4, -47.6, 'none'); c.name = 'A visitor'; c.yaw = S + 0.6; } },
      { type: 'find', task: 'Bring the bronzes home', items: [{ id: 'home', at: [0, -47.6], look: 'bronze', label: 'Place the bronze on the altar', done: (w) => { w.flags.heads = 5; } }] },
      { type: 'tell', shot: shots.altar, text: ['Oba Ewuare II receives the first returned Bronzes.', 'Many are still far away.', 'The kingdom remembers.'] },
    ],
    notes: ['Benin City was burned during the February 1897 invasion, and thousands of works were taken.', 'The bronze caster and the rescue are imagined.', 'The return of the Bronzes continues.'],
  },
];
