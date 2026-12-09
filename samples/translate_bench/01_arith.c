int soma(int a, int b) {
    return a + b;
}

int main(void) {
    int x = 7;
    int y = 3;
    int r = soma(x, y) * 2 - x / y + x % y;
    return r;
}
