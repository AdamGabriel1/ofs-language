struct ponto {
    int x;
    int y;
};

int distancia_manhattan(struct ponto a, struct ponto b) {
    int dx = a.x - b.x;
    int dy = a.y - b.y;
    if (dx < 0) dx = -dx;
    if (dy < 0) dy = -dy;
    return dx + dy;
}

int main(void) {
    struct ponto p;
    struct ponto q;
    p.x = 1;
    p.y = 2;
    q.x = 4;
    q.y = 6;
    return distancia_manhattan(p, q);
}
