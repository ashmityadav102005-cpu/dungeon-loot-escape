(function () {

  window.DUNGEON_LEVELS = [

    // LEVEL 1: FRACTIONAL DUNGEON
    {
      id: 1,
      name: "Fractional Dungeon",
      maxCapacity: 10,
      movesLimit: 40,

      start: {
        row: 1,
        col: 1
      },

      grid: [
        "##########",
        "#........#",
        "#........#",
        "#..##....#",
        "#........#",
        "#....#...#",
        "#........#",
        "#..#.....#",
        "#.......E#",
        "##########"
      ],

      chests: [
        {
          row: 2,
          col: 2,
          item: {
            id: 1,
            name: "Golden Sword",
            weight: 4,
            value: 20,
            type: "WHOLE"
          }
        },
        {
          row: 4,
          col: 5,
          item: {
            id: 2,
            name: "Magic Potion",
            weight: 8,
            value: 32,
            type: "DIVISIBLE"
          }
        },
        {
          row: 6,
          col: 7,
          item: {
            id: 3,
            name: "Diamond",
            weight: 3,
            value: 12,
            type: "DIVISIBLE"
          }
        }
      ]
    },

    // LEVEL 2: GREEDY TRAP
    {
      id: 2,
      name: "Greedy Trap",
      maxCapacity: 10,
      movesLimit: 40,

      start: {
        row: 1,
        col: 1
      },

      grid: [
        "##########",
        "#........#",
        "#..#.....#",
        "#........#",
        "#.....#..#",
        "#........#",
        "#..##....#",
        "#........#",
        "#.......E#",
        "##########"
      ],

      chests: [
        {
          row: 2,
          col: 7,
          item: {
            id: 1,
            name: "Dragon Treasure",
            weight: 6,
            value: 30,
            type: "WHOLE"
          }
        },
        {
          row: 5,
          col: 2,
          item: {
            id: 2,
            name: "Silver Chest",
            weight: 5,
            value: 24,
            type: "WHOLE"
          }
        },
        {
          row: 5,
          col: 7,
          item: {
            id: 3,
            name: "Gold Chest",
            weight: 5,
            value: 24,
            type: "WHOLE"
          }
        }
      ],

      expectedGreedyScore: 30,
      expectedDPScore: 48
    }

  ];

})();
