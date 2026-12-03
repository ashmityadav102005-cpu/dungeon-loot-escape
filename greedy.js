(function () {
  window.solveGreedy = function (items, maxCapacity) {
    if (!Array.isArray(items) || maxCapacity < 0) {
      throw new Error("Invalid input");
    }

    const sorted = [...items].sort(
      (a, b) => (b.value / b.weight) - (a.value / a.weight)
    );

    let remaining = maxCapacity;
    let totalValue = 0;
    let totalWeight = 0;
    const selectedItems = [];

    for (const item of sorted) {
      if (!["WHOLE", "DIVISIBLE"].includes(item.type)) {
        throw new Error("Invalid item type");
      }

      if (item.weight <= 0 || item.value < 0) {
        throw new Error("Invalid item");
      }

      if (remaining <= 0) break;

      if (item.type === "WHOLE") {
        if (item.weight <= remaining) {
          selectedItems.push({
            ...item,
            selectedWeight: item.weight,
            selectedValue: item.value,
            fraction: 1
          });

          remaining -= item.weight;
          totalWeight += item.weight;
          totalValue += item.value;
        }
      } else {
        const fraction = Math.min(1, remaining / item.weight);
        const weight = item.weight * fraction;
        const value = item.value * fraction;

        selectedItems.push({
          ...item,
          selectedWeight: weight,
          selectedValue: value,
          fraction
        });

        remaining -= weight;
        totalWeight += weight;
        totalValue += value;
      }
    }

    return {
      algorithm: "Greedy",
      totalWeight,
      totalValue,
      remainingCapacity: remaining,
      selectedItems
    };
  };
})();
