(function () {
  window.solveGreedy = function (items, maxCapacity) {

    // Validate input
    if (!Array.isArray(items)) {
      throw new Error("Items must be an array");
    }

    if (
      typeof maxCapacity !== "number" ||
      !Number.isFinite(maxCapacity) ||
      maxCapacity < 0
    ) {
      throw new Error("Invalid maxCapacity");
    }

    // Validate every item BEFORE calculating ratios
    for (const item of items) {
      if (
        !item ||
        !["WHOLE", "DIVISIBLE"].includes(item.type) ||
        typeof item.weight !== "number" ||
        !Number.isFinite(item.weight) ||
        item.weight <= 0 ||
        typeof item.value !== "number" ||
        !Number.isFinite(item.value) ||
        item.value < 0
      ) {
        throw new Error("Invalid item data");
      }
    }

    // Sort by value-to-weight ratio
    const sortedItems = [...items].sort(
      (a, b) =>
        (b.value / b.weight) - (a.value / a.weight)
    );

    let remainingCapacity = maxCapacity;
    let totalValue = 0;

    const pickedItems = [];

    for (const item of sortedItems) {

      if (remainingCapacity <= 0) break;

      let fraction = 0;
      let takenWeight = 0;
      let takenValue = 0;

      if (item.type === "WHOLE") {

        if (item.weight > remainingCapacity) {
          continue;
        }

        fraction = 1;
        takenWeight = item.weight;
        takenValue = item.value;

      } else if (item.type === "DIVISIBLE") {

        fraction = Math.min(
          1,
          remainingCapacity / item.weight
        );

        takenWeight = item.weight * fraction;
        takenValue = item.value * fraction;
      }

      if (fraction > 0) {

        pickedItems.push({
          id: item.id,
          name: item.name,
          weight: item.weight,
          value: item.value,
          type: item.type,
          fraction: Number(fraction.toFixed(4)),
          takenWeight: Number(takenWeight.toFixed(4)),
          takenValue: Number(takenValue.toFixed(4))
        });

        remainingCapacity -= takenWeight;
        totalValue += takenValue;
      }
    }

    return {
      score: Number(totalValue.toFixed(2)),
      pickedItems,
      timeComplexity: "O(n log n)",
      spaceComplexity: "O(1)"
    };
  };
})();
