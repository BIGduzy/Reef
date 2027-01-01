// Command reef-tala lays out one graph with TALA, the layout engine of D2.
//
// It reads a Request as JSON from standard input and writes a Response as JSON to standard output.
// When the graph can't be laid out, it writes the reason to standard error and exits with status 1.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
)

func run() error {
	var request Request
	if err := json.NewDecoder(os.Stdin).Decode(&request); err != nil {
		return fmt.Errorf("can't read the graph: %w", err)
	}
	response, err := layOut(context.Background(), request)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(response)
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
