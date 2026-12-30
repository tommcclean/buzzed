// The real Worker with a pretend AI, since the real one only exists on Cloudflare.
import worker from '../../api/src/index.ts';
export { Room } from '../../api/src/index.ts';
const CSV = '```csv\ncategory,type,question,answer,wrong answers,points,seconds\nPets,Multiple Choice,What do cats say?,Meow,Woof | Moo | Oink,10,20\nPets,True or False,Dogs can bark,True,,10,15\nPets,Closest Number,How many legs has a dog?,4,,10,20\nPets,Multiple Choice,Broken question?,,A | B,10,20\nPets,Odd One Out,Not a pet?,Cat|Dog,Emu | Yak | Elk,10,20\nPets,Multiple Choice,What do cows say?,Moo,Woof | Meow | Oink,10,20\nPets,True or False,Cats have nine lives,False,,10,15\nPets,True or False,Dogs can bark,True,,10,15\n```';
const withAi = (env: any) => ({ ...env, ROOMS: env.ROOMS, AI: { run: async (_: string, x: any) => ({ choices: [{ message: { content: x.messages[1].content.includes('nonsense') ? 'Sorry, no.' : CSV } }] }) } });
export default { fetch: (r: any, env: any) => worker.fetch(r, withAi(env)), scheduled: (e: any, env: any, c: any) => worker.scheduled(e, withAi(env), c) };
