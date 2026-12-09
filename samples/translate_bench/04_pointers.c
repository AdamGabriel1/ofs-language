void troca(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}

int main(void) {
    int x = 1;
    int y = 2;
    int *p = &x;
    troca(&x, &y);
    *p = *p + 10;
    return x * 10 + y;
}
