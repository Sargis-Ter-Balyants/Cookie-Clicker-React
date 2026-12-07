export const buildings = [
  { id: 'prep-bench', name: 'Prep Bench', price: '15', rate: '0.1', description: 'A tidy station for scooping and shaping the next tray.', tone: 'honey' },
  { id: 'hearth-oven', name: 'Hearth Oven', price: '100', rate: '1', description: 'A small brick oven with room for a perfectly timed batch.', tone: 'ember' },
  { id: 'flour-mill', name: 'Flour Mill', price: '1100', rate: '8', description: 'Fresh stone-ground flour keeps the dough coming.', tone: 'sage' },
  { id: 'sugar-works', name: 'Sugar Works', price: '12000', rate: '47', description: 'A copper pan turns raw sugar into a steady supply of caramel.', tone: 'rose' },
  { id: 'mixing-room', name: 'Mixing Room', price: '130000', rate: '260', description: 'Stand mixers knead a dozen bowls of dough side by side.', tone: 'honey' },
  { id: 'butter-dairy', name: 'Butter Dairy', price: '1400000', rate: '1400', description: 'Delivers cultured butter by the churn.', tone: 'sage' },
  { id: 'baking-school', name: 'Baking School', price: '20000000', rate: '7800', description: 'Apprentices bake their way through the house recipe book.', tone: 'ember' },
  { id: 'spice-house', name: 'Spice House', price: '330000000', rate: '44000', description: 'Toasts spices and blends them for every oven in the bakery.', tone: 'rose' },
  { id: 'delivery-fleet', name: 'Delivery Fleet', price: '5100000000', rate: '260000', description: 'A fleet of vans makes room for a fresh batch every morning.', tone: 'sage' },
  { id: 'test-kitchen', name: 'Test Kitchen', price: '75000000000', rate: '2700000', description: 'Perfects batches on a test line before sharing the recipe.', tone: 'honey' },
  { id: 'market-hall', name: 'Market Hall', price: '1e12', rate: '4e7', description: 'An indoor market lined with ovens and tasting counters.', tone: 'ember' },
  { id: 'midnight-shift', name: 'Midnight Shift', price: '9e12', rate: '3.6e8', description: 'A night crew keeps the ovens running until dawn.', tone: 'rose' },
  { id: 'thermal-foundry', name: 'Thermal Foundry', price: '8e13', rate: '3.1e9', description: 'Recovers heat from every batch and sends it back to the ovens.', tone: 'ember' },
  { id: 'solar-bakery', name: 'Solar Bakery', price: '6e14', rate: '2.25e10', description: 'Arrays of mirrors heat giant trays with sunlight alone.', tone: 'honey' },
  { id: 'harvest-coop', name: 'Harvest Co-op', price: '4.8e15', rate: '1.75e11', description: 'Growers coordinate the harvest around the bake schedule.', tone: 'sage' },
  { id: 'spiral-line', name: 'Spiral Line', price: '3.2e16', rate: '1.12e12', description: 'A continuous ribbon of dough winds through stacked ovens.', tone: 'rose' },
  { id: 'recipe-network', name: 'Recipe Network', price: '2.5e17', rate: '1.1e13', description: 'Neighborhood ovens share exact recipes and production schedules.', tone: 'honey' },
  { id: 'sky-kitchen', name: 'Sky Kitchen', price: '1.8e18', rate: '8.3e13', description: 'A floating kitchen travels to the wheat harvest.', tone: 'sage' },
  { id: 'orbit-oven', name: 'Orbit Oven', price: '1.25e19', rate: '5.4e14', description: 'A solar oven bakes trays as it circles the planet.', tone: 'ember' },
  { id: 'golden-colony', name: 'Golden Colony', price: '9.5e19', rate: '3.8e15', description: 'An entire settlement runs on fresh cookies.', tone: 'rose' },
] as const

export type Building = typeof buildings[number]
export type BuildingId = Building['id']
export const buildingById = new Map<BuildingId, Building>(buildings.map((building) => [building.id, building]))

const prepTechniques = [
  ['Steady Hands', '100', 1, 'double'],
  ['Bench Scraper', '500', 1, 'double'],
  ['Double Scoop', '10000', 10, 'double'],
  ['Shared Stations', '100000', 25, 'synergy'],
  ['Passing Trays', '1e6', 50, '5'],
  ['Open Counter', '1e7', 100, '10'],
  ['Kitchen Choreography', '1e8', 150, '20'],
  ['Rolling Service', '1e9', 200, '20'],
  ['Split Stations', '1e11', 250, '20'],
  ['Kitchen Relay', '1e14', 300, '20'],
  ['Batch Routing', '1e17', 350, '20'],
  ['Synchronized Trays', '1e20', 400, '20'],
  ['Service Floors', '1e23', 450, '20'],
  ['Coordinated Kitchens', '1e26', 500, '20'],
  ['House Bake Schedule', '1e29', 550, '20'],
] as const

const workshopMethods = [
  ['Tuned Equipment', 1, '10'], ['Better Materials', 5, '50'],
  ['Batch Practice', 25, '500'], ['Faster Turnover', 50, '5e4'],
  ['Second Station', 100, '5e6'], ['Precision Tools', 150, '5e8'],
  ['Team Training', 200, '5e11'], ['Continuous Supply', 250, '5e14'],
  ['Overnight Prep', 300, '5e17'], ['Clockwork Schedule', 350, '5e20'],
  ['Shared Infrastructure', 400, '5e23'], ['Specialist Crew', 450, '5e26'],
  ['Master Workshop', 500, '5e29'], ['Full Capacity', 550, '5e32'],
  ['Flagship Workshop', 600, '5e37'],
] as const

export interface Upgrade {
  id: string
  building: BuildingId
  name: string
  price: string
  basePrice?: string
  owned: number
  effect: 'double' | 'synergy' | 'amplify'
  factor: string
  description: string
}

export const upgradeGroups: readonly (readonly Upgrade[])[] = buildings.map((building) => {
  if (building.id === 'prep-bench') {
    return prepTechniques.map(([name, price, owned, effect], tier): Upgrade => ({
      id: building.id + '-' + (tier + 1),
      building: building.id,
      name, price, owned,
      effect: effect === 'double' || effect === 'synergy' ? effect : 'amplify',
      factor: effect === 'double' ? '2' : effect === 'synergy' ? '0.1' : effect,
      description: effect === 'double' ? 'Doubles hand baking and Prep Bench base output.'
        : effect === 'synergy' ? 'Adds 0.1 cookies per other building to each hand bake and Prep Bench.'
        : 'Multiplies the Shared Stations bonus by ' + effect + '.',
    }))
  }
  return workshopMethods.map(([method, owned, price], tier): Upgrade => ({
    id: building.id + '-' + (tier + 1),
    building: building.id,
    name: building.name + ' · ' + method,
    price, basePrice: building.price, owned,
    effect: 'double', factor: '2',
    description: 'Doubles ' + building.name + ' output.',
  }))
})

export const upgrades = upgradeGroups.flat()
export const upgradeById = new Map(upgrades.map((upgrade) => [upgrade.id, upgrade]))

export const stationery = [
  'Good dough takes its time.',
  'There’s always room for one more tray.',
  'A little butter goes a long way.',
  'The first tray is for the baker.',
  'Fresh air, warm ovens, good company.',
  'A full tin is a fine thing to share.',
]
