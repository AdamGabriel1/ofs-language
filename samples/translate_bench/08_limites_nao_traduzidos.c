/* Construcoes que docs/TOOLS.md lista como NAO traduzidas: union e ponteiro para struct. */
union dado {
    int i;
    float f;
};

struct no {
    int valor;
};

int ler_valor(struct no *n) {
    return n->valor;
}

int usa_union(void) {
    union dado d;
    d.i = 3;
    return d.i;
}

int soma(int a, int b) {
    return a + b;
}

int main(void) {
    struct no n;
    n.valor = 4;
    return soma(ler_valor(&n), usa_union());
}
