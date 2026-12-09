int soma_ate(int n) {
    int total = 0;
    for (int i = 1; i <= n; i++) {
        total += i;
    }
    return total;
}

int main(void) {
    int k = 0;
    while (k < 5) {
        k++;
    }
    do {
        k--;
    } while (k > 2);
    return soma_ate(10) + k;
}
