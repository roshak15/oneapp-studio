const fs = require('fs');
// It's too complex to write a full dead code analyzer in python/JS on the spot.
// Let's use ripgrep to find common patterns of unused vars manually, or just use the optimizer heuristics.
