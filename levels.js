(function () {
  window.DUNGEON_LEVELS = [
    {
      id: 1,
      name: "Fractional Dungeon",
      description: "Collect treasures using fractional selection.",
      maxCapacity: 10,

      items: [
        {
          id: 1,
          name: "Golden Sword",
          weight: 4,
          value: 20,
          type: "WHOLE"
        },
        {
          id: 2,
          name: "Magic Potion",
          weight: 8,
          value: 32,
          type: "DIVISIBLE"
        },
        {
          id: 3,
          name: "Diamond",
          weight: 3,
          value: 12,
          type: "DIVISIBLE"
        }
      ]
    },

    {
      id: 2,
      name: "Greedy Trap",
      description: "DP can beat Greedy in this level.",
      maxCapacity: 10,

      items: [
        {
          id: 1,
          name: "Dragon Treasure",
          weight: 6,
          value: 30,
          type: "WHOLE"
        },
        {
          id: 2,
          name: "Silver Chest",
          weight: 5,
          value: 24,
          type: "WHOLE"
        },
        {
          id: 3,
          name: "Gold Chest",
          weight: 5,
          value: 24,
          type: "WHOLE"
        }
      ],

      expectedGreedyScore: 30,
      expectedDPScore: 48
    }
  ];
})();
