// One independently seeded table per CUDA thread. Also compiled by oracle.cpp.
#ifdef __CUDACC__
#define D __device__
#else
#define D
#include "../Source/Tide/BoardBalance.h"
#endif
struct Board {
  int tiles[19][6], edges[72][2], incident[54][3], port[54], material[19],
      number[19];
};
enum {
  Roll,
  End,
  Claim,
  Road,
  City,
  Buy,
  Play,
  Bank,
  Ask,
  Accept,
  Pass,
  Counter,
  Deal,
  Cancel,
  Discard,
  Move,
  Steal,
  Pick
};
struct Action {
  int kind, x, terms[5];
};
struct Mask {
  int kind[18], claim[54], road[72], city[54], play[4], bank[25], deal[4],
      discard[5], move[19], steal[4], pick[5];
};
struct Player {
  int res[5], dev[5], fresh[5], score, army, route, huts, towers, roads, owed;
  D int total() {
    int s = 0;
    for (int i : res) s += i;
    return s;
  }
  D int publicScore() { return score - dev[4]; }
};
struct Game {
  int n, c, picks, anchor, roll, turn, robber, free, pawn, theft, choose,
      played, longest, largest, poll, reply, winner, steps;
  int terrain[19], number[19], owner[54], level[54], edge[72], supply[5],
      deck[25], left;
  Player p[4];
  int ask[5], offers[4][5], attempts, reject[4][16][5], count[4], fatigue[4],
      direct;
  unsigned seed;
  D int rng(int m) {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return seed % m;
  }
  D void reset(const Board& b, unsigned s, int seats, int fixed) {
    *this = Game{};
    seed = s ? s : 1;
    n = seats ? seats : 2 + rng(3);
    c = fixed ? 0 : rng(n);
    anchor = longest = largest = winner = reply = -1;
    for (int& i : owner) i = -1;
    for (int& i : edge) i = -1;
    for (int& i : supply) i = 19;
    for (int i = 0; i < 25; i++) {
      int j = rng(i + 1);
      deck[i] = deck[j];
      deck[j] = i < 14 ? 0 : i < 20 ? 1 + (i - 14) / 2 : 4;
    }
    left = 25;
    robber = tide_map::center;
    if (fixed) {
      for (int i = 0; i < 19; ++i) {
        terrain[i] = b.material[i];
        number[i] = b.number[i];
      }
    } else {
      tide_map::Score score{};
      tide_map::shuffle(b.tiles, b.edges, b.material, b.number, seed, terrain, number, score);
    }
  }
  D int actor() {
    if (reply >= 0) return reply;
    for (int j = 0; j < n; j++)
      if (p[j].owed) return j;
    return c;
  }
  D int other(const Board& b, int e, int v) {
    return b.edges[e][0] + b.edges[e][1] - v;
  }
  D bool link(const Board& b, int v) {
    for (int e : b.incident[v])
      if (e >= 0 && edge[e] == c) return true;
    return false;
  }
  D bool site(const Board& b, int v) {
    if (owner[v] >= 0) return false;
    for (int e : b.incident[v])
      if (e >= 0 && owner[other(b, e, v)] >= 0) return false;
    return true;
  }
  D bool buildRoad(const Board& b, int e) {
    if (edge[e] >= 0 || p[c].roads >= 15) return false;
    for (int v : b.edges[e])
      if (anchor >= 0 ? v == anchor
                      : owner[v] == c || (owner[v] < 0 && link(b, v)))
        return true;
    return false;
  }
  D int rate(const Board& b, int j, int r) {
    int a = 4;
    for (int v = 0; v < 54; v++)
      if (owner[v] == j) {
        if (b.port[v] == r) return 2;
        if (b.port[v] == 5) a = 3;
      }
    return a;
  }
  D bool victim(const Board& b, int j) {
    if (j == c || !p[j].total()) return false;
    for (int v : b.tiles[robber])
      if (owner[v] == j) return true;
    return false;
  }
  D bool termsOK(int j, int* a) {
    if (j < 0 || j >= n || j == c) return false;
    bool x = false, y = false;
    for (int r = 0; r < 5; r++) {
      if (a[r] > p[j].res[r] || -a[r] > p[c].res[r]) return false;
      x |= a[r] > 0;
      y |= a[r] < 0;
    }
    return x && y;
  }
  D bool askOK(int* terms) {
    bool positive = false, negative = false, funded = false;
    for (int r = 0; r < 5; r++) {
      if (terms[r] < -p[c].res[r] || terms[r] > 19) return false;
      positive |= terms[r] > 0; negative |= terms[r] < 0;
    }
    for (int j = 0; j < n; j++) if (j != c) {
      bool fits = true;
      for (int r = 0; r < 5; r++) if (terms[r] > p[j].res[r]) fits = false;
      funded |= fits;
    }
    return positive && negative && funded;
  }
  D void legal(const Board& b, Mask& m) {
    m = Mask{};
    int* k = m.kind;
    if (winner >= 0) return;
    int a = actor();
    Player& u = p[a];
    int* h = u.res;
    if (reply >= 0) {
      k[Accept] = termsOK(a, ask);
      k[Pass] = 1;
      return;
    }
    if (poll) {
      k[Cancel] = 1;
      for (int j = 0; j < n; j++) {
        bool same = true;
        for (int r = 0; r < 5; r++) same &= offers[j][r] == ask[r];
        k[Deal] |= m.deal[j] = same && termsOK(j, offers[j]);
      }
      return;
    }
    if (u.owed) {
      for (int r = 0; r < 5; r++) k[Discard] |= m.discard[r] = h[r] > 0;
      return;
    }
    if (pawn) {
      for (int t = 0; t < 19; t++) k[Move] |= m.move[t] = t != robber;
      return;
    }
    if (theft) {
      for (int j = 0; j < n; j++) k[Steal] |= m.steal[j] = victim(b, j);
      return;
    }
    if (choose) {
      for (int i = 0; i < 5; i++)
        k[Pick] |= m.pick[i] = choose < 0 || supply[i];
      return;
    }
    bool setup = picks < 2 * n;
    if (anchor >= 0 || free || (!setup && roll && h[0] && h[1]))
      for (int i = 0; i < 72; i++) k[Road] |= m.road[i] = buildRoad(b, i);
    if (anchor >= 0 || free) return;
    if (!setup && !played)
      for (int i = 0; i < 4; i++)
        k[Play] |= m.play[i] = u.dev[i] > u.fresh[i] &&
                               (i != 1 || u.roads < 15) &&
                               (i != 2 || supply[0] + supply[1] + supply[2] +
                                              supply[3] + supply[4]);
    if (!setup && !roll) {
      k[Roll] = 1;
      return;
    }
    if (setup || (u.huts < 5 && h[0] && h[1] && h[3] && h[4]))
      for (int v = 0; v < 54; v++)
        k[Claim] |= m.claim[v] = site(b, v) && (setup || link(b, v));
    if (setup) return;
    if (u.towers < 4 && h[2] >= 3 && h[3] >= 2)
      for (int v = 0; v < 54; v++)
        k[City] |= m.city[v] = owner[v] == a && level[v] == 1;
    k[End] = 1;
    for (int j = 0; j < n; j++) if (j != c)
      for (int r = 0; r < 5; r++) for (int q = 0; q < 5; q++)
        k[Ask] |= r != q && p[c].res[r] > 0 && p[j].res[q] > 0;
    k[Buy] = left && h[2] && h[3] && h[4];
    for (int i = 0; i < 5; i++)
      if (h[i] >= rate(b, a, i))
        for (int j = 0; j < 5; j++)
          k[Bank] |= m.bank[5 * i + j] = i != j && supply[j];
  }
  // Iterative edge-simple DFS. A foreign building stops traversal, not
  // departure.
  D int length(const Board& b, int j) {
    int best = 0, path[16], pos[16], used[72] = {}, via[16];
    for (int start = 0; start < 54; start++) {
      int d = 0;
      path[0] = start;
      pos[0] = 0;
      while (d >= 0) {
        int v = path[d];
        if (d > best) best = d;
        if (pos[d] == 3 || (d && owner[v] >= 0 && owner[v] != j)) {
          if (d) used[via[d]] = 0;
          --d;
          continue;
        }
        int e = b.incident[v][pos[d]++];
        if (e < 0 || edge[e] != j || used[e]) continue;
        used[e] = 1;
        via[++d] = e;
        path[d] = other(b, e, v);
        pos[d] = 0;
      }
    }
    return best;
  }
  D void prize(int& holder, int floor, bool army) {
    int best = floor - 1, w = -1;
    for (int j = 0; j < n; j++) {
      int v = army ? p[j].army : p[j].route;
      if (v > best) {
        best = v;
        w = j;
      } else if (v == best)
        w = -1;
    }
    if (holder >= 0) {
      if (best >= floor && (army ? p[holder].army : p[holder].route) == best)
        return;
      p[holder].score -= 2;
    }
    holder = w;
    if (w >= 0) p[w].score += 2;
  }
  D void pay(int j, int r, int q) {
    supply[r] += q;
    p[j].res[r] -= q;
  }
  D void produce(const Board& b) {
    int need[4][5] = {};
    for (int t = 0; t < 19; t++)
      if (t != robber && number[t] == roll)
        for (int v : b.tiles[t])
          if (owner[v] >= 0) need[owner[v]][terrain[t]] += level[v];
    for (int r = 0; r < 5; r++) {
      int sum = 0, num = 0;
      for (int j = 0; j < n; j++) {
        sum += need[j][r];
        num += need[j][r] > 0;
      }
      if (sum > supply[r] && num > 1) continue;
      for (int j = 0; j < n; j++)
        pay(j, r, -(need[j][r] > supply[r] ? supply[r] : need[j][r]));
    }
  }
  D void exchange(int j, int* terms) {
    for (int r = 0; r < 5; r++) {
      p[c].res[r] += terms[r];
      p[j].res[r] -= terms[r];
    }
    attempts /= 2;
    for (int& f : fatigue) f /= 2;
  }
  D void step(const Board& b, Action z, int forced = -1) {
    int a = actor(), x = z.x, k = z.kind;
    if (k == Counter || (k == Ask && !askOK(z.terms))) return;
    if (k == Deal) {
      if (!poll || reply >= 0 || a != c || x < 0 || x >= n || !termsOK(x, offers[x])) return;
      for (int r = 0; r < 5; r++) if (offers[x][r] != ask[r]) return;
    }
    Player& u = p[a];
    steps++;
    if (k == Ask) {
      attempts++;
      poll = 1;
      reply = (c + 1) % n;
      for (int r = 0; r < 5; r++) {
        ask[r] = z.terms[r];
        for (int j = 0; j < 4; j++) offers[j][r] = 0;
      }
    } else if (reply >= 0) {
      if (k == Pass) {
        int slot = count[a]++ % 16;
        for (int r = 0; r < 5; r++) reject[a][slot][r] = ask[r];
        fatigue[a]++;
      } else if (direct)
        exchange(a, ask);
      else
        for (int r = 0; r < 5; r++)
          offers[a][r] = k == Accept ? ask[r] : z.terms[r];
      reply = direct ? -1 : (a + 1) % n;
      if (reply == c) reply = -1;
      direct = 0;
    } else if (k == Deal || k == Cancel) {
      if (k == Deal) exchange(x, offers[x]);
      poll = 0;
    } else if (k == End) {
      for (int& i : u.fresh) i = 0;
      turn++;
      steps = attempts = 0;
      for (int& f : fatigue) f = 0;
      c = (c + 1) % n;
      roll = played = 0;
    } else if (k == Roll) {
      roll = forced >= 0 ? forced : 2 + rng(6) + rng(6);
      if (roll == 7) {
        pawn = 1;
        for (int j = 0; j < n; j++) {
          int s = p[j].total();
          p[j].owed = s > 7 ? s / 2 : 0;
        }
      } else
        produce(b);
    } else if (k == Claim) {
      owner[x] = c;
      level[x] = 1;
      u.huts++;
      u.score++;
      if (picks < 2 * n) {
        anchor = x;
        if (picks >= n)
          for (int t = 0; t < 19; t++)
            if (terrain[t] < 5 && supply[terrain[t]])
              for (int v : b.tiles[t])
                if (v == x) pay(c, terrain[t], -1);
      } else
        for (int r = 0; r < 5; r++)
          if (r != 2) pay(c, r, 1);
    } else if (k == Road) {
      edge[x] = c;
      u.roads++;
      if (anchor >= 0) {
        anchor = -1;
        picks++;
        if (picks < n)
          c = (c + 1) % n;
        else if (picks > n && picks < 2 * n)
          c = (c + n - 1) % n;
      } else if (free)
        --free;
      else {
        pay(c, 0, 1);
        pay(c, 1, 1);
      }
    } else if (k == City) {
      level[x] = 2;
      u.huts--;
      u.towers++;
      u.score++;
      pay(c, 2, 3);
      pay(c, 3, 2);
    } else if (k == Buy) {
      for (int r = 2; r < 5; r++) pay(c, r, 1);
      int card = deck[--left];
      if (forced >= 0) card = forced;
      u.dev[card]++;
      u.fresh[card]++;
      u.score += card == 4;
    } else if (k == Play) {
      u.dev[x]--;
      played = 1;
      if (x == 0) {
        u.army++;
        pawn = 1;
        prize(largest, 3, true);
      }
      if (x == 1) free = 2;
      if (x == 2) {
        int s = 0;
        for (int i : supply) s += i;
        choose = s > 2 ? 2 : s;
      }
      if (x == 3) choose = -1;
    } else if (k == Bank) {
      pay(c, x / 5, rate(b, c, x / 5));
      pay(c, x % 5, -1);
    } else if (k == Discard) {
      pay(a, x, 1);
      u.owed--;
    } else if (k == Move) {
      pawn = 0;
      robber = x;
      for (int j = 0; j < n; j++) theft |= victim(b, j);
    } else if (k == Steal) {
      int r = 0, i = rng(p[x].total());
      while (i >= p[x].res[r]) i -= p[x].res[r++];
      if (forced >= 0) r = forced;
      u.res[r]++;
      p[x].res[r]--;
      theft = 0;
    } else if (k == Pick) {
      if (choose > 0) {
        pay(c, x, -1);
        --choose;
      } else {
        for (int j = 0; j < n; j++)
          if (j != c) {
            u.res[x] += p[j].res[x];
            p[j].res[x] = 0;
          }
        choose = 0;
      }
    }
    if (k != Ask && k != Pass && k != Accept && k != Counter && k != Cancel)
      for (int& q : count) q = 0;
    if (k == Claim || k == Road) {
      for (int j = 0; j < n; j++)
        if (k == Claim || j == a) p[j].route = length(b, j);
      prize(longest, 5, false);
    }
    if (free) {
      bool any = false;
      for (int i = 0; i < 72; i++) any |= buildRoad(b, i);
      if (!any) free = 0;
    }
    if (p[c].score >= 10) winner = c;
  }
};
