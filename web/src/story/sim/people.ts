/** Who is who, from Knowledge_base/README.md. `voice` names used in dialogue map to these. */
export interface Person { name: string; when: string; about: string }
export const PEOPLE: Record<string, Person> = {
  ewuare: { name: 'Oba Ewuare I', when: '15th century', about: 'Formerly Prince Ogun. He defeated his brother Uwaifiokun, rebuilt and fortified Benin City, and began the tradition of bronze commemorative heads.' },
  emotan: { name: 'Emotan', when: '15th century', about: 'A market trader who sheltered Prince Ogun and warned him of the plot against his life.' },
  ozolua: { name: 'Oba Ozolua the Conqueror', when: 'Late 15th century', about: 'He widened the kingdom east and west and is credited with hundreds of battles. He was among the first Obas to deal with the Portuguese.' },
  esigie: { name: 'Oba Esigie', when: 'Early 16th century', about: 'Son of Ozolua and Idia. He won a civil war, defended the kingdom against the Igala, and created the title of iyoba for his mother.' },
  idia: { name: 'Queen Idia', when: 'Early 16th century', about: 'The first iyoba, or queen mother. She advised Esigie and is said to have led her own army. Her face is remembered in the famous ivory pendant mask.' },
  ovonramwen: { name: 'Oba Ovonramwen', when: 'Died 1914', about: 'The last sovereign Oba before the invasion. He guarded the independence of the kingdom and was later exiled to Calabar.' },
  asoro: { name: 'Asoro', when: 'Died 1897', about: 'A war leader remembered for declaring that no one but the Oba should pass the road. Legend says bullets could not harm him while he never looked back.' },
  ologbosere: { name: 'Ologbosere', when: 'Died 1899', about: 'Second-in-command of the army. He led the resistance after the city fell, until he was betrayed and executed.' },
  ezomo: { name: 'The Ezomo', when: 'A title', about: 'Commander-in-chief of the Benin army.' },
  aveiro: { name: 'João Afonso de Aveiro', when: 'About 1485', about: 'The Portuguese explorer whose arrival opened trade with the kingdom.' },
  gallwey: { name: 'Henry Gallwey', when: '1892', about: 'The British officer behind the treaty of 1892.' },
  uwaifiokun: { name: 'Uwaifiokun', when: '15th century', about: 'Brother of Prince Ogun, who held the throne while Ogun was in exile.' },
};
export const VOICES: Record<string, string> = { ogun: 'Prince Ogun', ...Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => [k, p.name])), ezomo: 'The Ezomo', delegate: 'A delegate', chair: 'The chairman', officer: 'British officer', warrior: 'Benin warrior', caster: 'Bronze caster', gallwey: 'Gallwey', aveiro: 'Aveiro', ovonramwen: 'Oba Ovonramwen', trader: 'A market trader', shopper: 'A shopper', carrier: 'A carrier', elder: 'An elder', drummer: 'A drummer', guard: 'A guard', toll: 'The toll keeper', headman: 'The river headman' };

export const TIMELINE: [string, string][] = [
  ['c. 900', 'Igodomigodo begins to grow into what becomes the kingdom.'], ['c. 1180', 'Eweka becomes the first Oba.'], ['c. 1280', 'Ewedo moves the court to Benin City. Oguola builds the first moats.'],
  ['c. 1440', 'Ewuare takes the throne and expands the kingdom.'], ['c. 1485', 'The Portuguese arrive and trade begins.'], ['c. 1504', 'Esigie becomes Oba.'], ['1516', 'Benin bans the sale of male slaves to Portugal.'], ['1553', 'The first British expedition arrives.'],
  ['1884-1885', 'The Berlin Conference.'], ['1892', 'The Gallwey Treaty.'], ['1896', 'Benin halts its palm produce supplies.'], ['January 1897', 'Phillips’s party is attacked near Ugbine.'], ['February 1897', 'The British invasion. Benin City burns and the Bronzes are looted.'],
  ['1899', 'Ologbosere is executed.'], ['1914', 'Ovonramwen dies. The kingship is revived under British rule.'], ['c. 1933', 'Akenzua II begins the campaign to bring the Bronzes home.'], ['2022', 'Oba Ewuare II receives the first returned Bronzes.'],
];
