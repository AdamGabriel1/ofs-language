int classifica(int n) {
    switch (n) {
        case 0:
            return 10;
        case 1:
            return 20;
        default:
            return 30;
    }
}

int sinal(int n) {
    if (n > 0) {
        return 1;
    } else if (n < 0) {
        return -1;
    } else {
        return 0;
    }
}

int main(void) {
    return classifica(1) + sinal(-5);
}
