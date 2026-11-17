# Feature boundary

Each operational capability owns its UI/application orchestration under a dedicated feature folder. Features may depend on `domain` contracts and narrow `shared` interfaces; they must not reach into another feature's internal files.

Slice 1 implements only `foundation`, a non-operational local screen used to verify the application shell. Inventory, access, orders, scanner, dashboard, imports, and monitoring are added only in their approved implementation slices and are not exposed as placeholders.
