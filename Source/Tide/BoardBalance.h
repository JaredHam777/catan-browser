#ifndef TIDE_BOARD_BALANCE_H
#define TIDE_BOARD_BALANCE_H
#ifdef __CUDACC__
#define TIDE_MAP_FN __device__ inline
#else
#define TIDE_MAP_FN inline
#endif

// Shared by the Unreal preview, CPU reference and NVRTC simulator.
namespace tide_map {
constexpr int center = 9;
constexpr int candidates = 3;
struct Score {
    int peak, firstSpread, pairSpread[3];
};

TIDE_MAP_FN int draw(unsigned& state, int count) {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return state % count;
}

// The canonical board has its desert at index 9. Permute the other 18 slots.
TIDE_MAP_FN void permute(const int* source, int* dest, unsigned& state) {
    for (int i = 0; i < 19; ++i) dest[i] = source[i];
    for (int i = 17; i > 0; --i) {
        int j = draw(state, i + 1);
        int a = i + (i >= center), b = j + (j >= center);
        int tmp = dest[a]; dest[a] = dest[b]; dest[b] = tmp;
    }
}

TIDE_MAP_FN int measure(const int tiles[][6], const int edges[][2],
                         const int* numbers, Score& score) {
    int yield[54] = {};
    for (int t = 0; t < 19; ++t) {
        int n = numbers[t];
        if (!n) continue;
        int pips = n < 7 ? n - 1 : 13 - n;
        for (int k = 0; k < 6; ++k) {
            int v = tiles[t][k];
            yield[v] += pips;
        }
    }
    // Greedy legal claims, breaking equal production by lowest site index.
    // One eight-pick sequence supplies the prefixes for all three drafts.
    int picks[8];
    for (int i = 0; i < 8; ++i) {
        int best = 0;
        for (int v = 1; v < 54; ++v)
            if (yield[v] > yield[best]) best = v;
        picks[i] = yield[best];
        yield[best] = -1;
        for (int e = 0; e < 72; ++e) {
            if (edges[e][0] == best) yield[edges[e][1]] = -1;
            if (edges[e][1] == best) yield[edges[e][0]] = -1;
        }
    }
    score.peak = picks[0];
    score.firstSpread = picks[0] - picks[3];
    int loss = score.firstSpread * score.firstSpread;
    for (int n = 2; n <= 4; ++n) {
        int low = 99, high = 0;
        for (int i = 0; i < n; ++i) {
            int total = picks[i] + picks[2*n - 1 - i];
            if (total < low) low = total;
            if (total > high) high = total;
        }
        score.pairSpread[n-2] = high - low;
        loss += (high - low) * (high - low);
    }
    return loss;
}

TIDE_MAP_FN void shuffle(const int tiles[][6], const int edges[][2],
                         const int* materials, const int* tokens, unsigned& state,
                         int* terrain, int* numbers, Score& score) {
    if (!state) state = 1;
    int best = -1;
    // Keep the earliest minimum. Every layout is eligible, even a triple red.
    for (int i = 0; i < candidates; ++i) {
        int land[19], rolls[19];
        permute(materials, land, state);
        permute(tokens, rolls, state);
        Score trial{};
        int loss = measure(tiles, edges, rolls, trial);
        if (best < 0 || loss < best) {
            best = loss;
            score = trial;
            for (int t = 0; t < 19; ++t) {
                terrain[t] = land[t];
                numbers[t] = rolls[t];
            }
        }
    }
}
}
#undef TIDE_MAP_FN
#endif
