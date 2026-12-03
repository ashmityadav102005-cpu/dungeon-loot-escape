
(function (window) {
    "use strict";

    function solveDP(items, maxCapacity) {

        items = Array.isArray(items) ? items : [];

        const capacity = Number(maxCapacity);

        if (!Number.isFinite(capacity) || capacity <= 0) {
            return {
                maxScore: 0,
                selectedItems: [],
                dpTable: [[0]],
                timeComplexity: "O(n * W)",
                spaceComplexity: "O(n * W)"
            };
        }

        // Select only valid WHOLE items
        const validItems = items.filter(item =>
            item &&
            item.type === "WHOLE" &&
            Number.isFinite(Number(item.weight)) &&
            Number(item.weight) > 0 &&
            Number.isFinite(Number(item.value)) &&
            Number(item.value) >= 0
        );

        // Convert decimal weights into integer units
        const decimalPlaces = Math.max(
            0,
            ...[capacity, ...validItems.map(i => Number(i.weight))]
                .map(v => {
                    const text = String(v);
                    return text.includes(".")
                        ? text.split(".")[1].length
                        : 0;
                })
        );

        const scale = Math.pow(10, Math.min(decimalPlaces, 6));
        const W = Math.round(capacity * scale);

        const n = validItems.length;

        const weights = validItems.map(item =>
            Math.round(Number(item.weight) * scale)
        );

        const values = validItems.map(item =>
            Number(item.value)
        );

        // Create DP table
        const dp = Array.from(
            { length: n + 1 },
            () => Array(W + 1).fill(0)
        );

        // Dynamic Programming
        for (let i = 1; i <= n; i++) {

            const wt = weights[i - 1];
            const val = values[i - 1];

            for (let w = 0; w <= W; w++) {

                if (wt <= w) {
                    dp[i][w] = Math.max(
                        dp[i - 1][w],
                        val + dp[i - 1][w - wt]
                    );
                } else {
                    dp[i][w] = dp[i - 1][w];
                }
            }
        }

        // Backtracking
        const selectedItems = [];
        let remaining = W;

        for (let i = n; i >= 1; i--) {

            if (dp[i][remaining] !== dp[i - 1][remaining]) {

                const item = validItems[i - 1];

                selectedItems.push({
                    id: item.id,
                    name: item.name,
                    weight: item.weight,
                    value: item.value,
                    type: item.type,
                    fraction: 1
                });

                remaining -= weights[i - 1];
            }
        }

        selectedItems.reverse();

        return {
            maxScore: dp[n][W],
            selectedItems: selectedItems,
            dpTable: dp,
            timeComplexity: "O(n * W)",
            spaceComplexity: "O(n * W)"
        };
    }

    // Expose globally
    window.solveDP = solveDP;

    // Test case: DP beats ratio-based Greedy on whole items
    const testItems = [
        { id: "A", name: "Relic A", weight: 6, value: 30, type: "WHOLE" },
        { id: "B", name: "Relic B", weight: 5, value: 25, type: "WHOLE" },
        { id: "C", name: "Relic C", weight: 5, value: 25, type: "WHOLE" }
    ];

    console.log("DP Test Result:", window.solveDP(testItems, 10));

})(window);
