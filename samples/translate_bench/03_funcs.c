int fatorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * fatorial(n - 1);
}

int maior(int a, int b) {
    return a > b ? a : b;
}

int main(void) {
    return maior(fatorial(4), 10);
}
