// WebMCP: lets an AI agent in the visitor's browser read the profile and move around the page.
// The draft API has changed names, so this supports navigator.modelContext and the newer window.toolManager.
const context = navigator.modelContext ?? document.modelContext;
const manager = window.toolManager;

const read = async (path) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res;
};
const profile = async () => (await read('/profile.json')).json();
const none = { type: 'object', properties: {}, additionalProperties: false };
const sections = ['top', 'work', 'experience', 'about', 'toolbox', 'name', 'contact'];

const tools = [
  {
    name: 'get_profile',
    title: 'Get profile',
    description: 'Full profile of Arif Mammadov as Markdown: work, experience, education and skills.',
    inputSchema: none,
    run: async () => (await read('/index.md')).text(),
  },
  {
    name: 'list_projects',
    title: 'List projects',
    description: 'Products and client websites Arif Mammadov has built, as JSON.',
    inputSchema: none,
    run: async () => JSON.stringify((await profile()).projects),
  },
  {
    name: 'get_contact',
    title: 'Get contact details',
    description: 'How to reach Arif Mammadov: email, LinkedIn, location and resume link, as JSON.',
    inputSchema: none,
    run: async () => JSON.stringify((await profile()).contact),
  },
  {
    name: 'show_section',
    title: 'Show a section',
    description: 'Scroll the page to one of its sections so the visitor can see it.',
    inputSchema: { type: 'object', properties: { section: { type: 'string', enum: sections } }, required: ['section'], additionalProperties: false },
    changes: true,
    run: async ({ section } = {}) => {
      if (!sections.includes(section)) throw new Error(`Unknown section. Use one of: ${sections.join(', ')}`);
      document.querySelector(`.menu-list a[href="#${section}"]`).click();
      return `Now showing: ${section}`;
    },
  },
];

for (const { name, title, description, inputSchema, changes, run } of tools) {
  try {
    if (context) {
      await context.registerTool({
        name, title, description, inputSchema,
        annotations: { readOnlyHint: !changes },
        execute: async (input) => ({ content: [{ type: 'text', text: await run(input) }] }),
      });
    } else if (manager) {
      await manager.registerTool({
        name,
        naturalLanguageProperties: {
          title, description, inputSchema,
          outputSchema: { type: 'string' },
          annotations: { effectHint: changes ? 'modifies' : 'none' },
        },
        execute: run,
      });
    }
  } catch (err) {
    console.warn(`WebMCP tool ${name} was not registered.`, err);
  }
}
